import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:dio/dio.dart';

import '../offline/snapshots.dart';
import 'answer_cache.dart';
import 'api_exception.dart';

class ApiClient {
  ApiClient({
    required String baseUrl,
    required this._tokenProvider,
    required this._localeProvider,
    this.appVersion = '1.4.0',
    this.snapshots,
    this.waitForConnection,
    this.retryAfter = const <Duration>[Duration(milliseconds: 500), Duration(milliseconds: 1500)],
    Dio? dio,
  }) : _dio =
           dio ??
           Dio(
             BaseOptions(
               baseUrl: baseUrl,
               connectTimeout: const Duration(seconds: 10),
               receiveTimeout: const Duration(seconds: 15),
               headers: <String, Object>{'Accept': 'application/json'},
             ),
           ) {
    _dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (RequestOptions options, RequestInterceptorHandler handler) async {
          final String? token = await _tokenProvider();
          if (token != null && token.isNotEmpty) {
            options.headers['Authorization'] = 'Bearer $token';
          }
          options.headers['X-Client'] = 'mobile/$appVersion';
          options.headers['Accept-Language'] = _localeProvider();
          options.headers['X-Request-Id'] ??=
              '${DateTime.now().microsecondsSinceEpoch}-${options.path.hashCode.abs()}';
          handler.next(options);
        },
      ),
    );
  }

  final Dio _dio;
  final Future<String?> Function() _tokenProvider;
  final String Function() _localeProvider;
  final String appVersion;

  /// Encrypted copies of the patient's own pages, for when the service cannot answer.
  final SnapshotStore? snapshots;

  /// Asks the person whether to wait for the connection. True: it is back, try the same thing again.
  final Future<bool> Function()? waitForConnection;

  /// Waiting times before a question (never a change) is asked again after a server or network problem.
  final List<Duration> retryAfter;
  final AnswerCache _answers = AnswerCache();

  /// Before a refresh that the user asked for: the next answers come from the server.
  void forgetAnswers() => _answers.forget();

  Future<Map<String, Object?>> getJson(
    String path, {
    Map<String, Object?>? query,
    Map<String, String>? headers,
  }) async {
    return _answers.get(
      path,
      user: await _tokenProvider(),
      key: '${_localeProvider()} ${Uri(path: path, queryParameters: query?.map((String k, Object? v) => MapEntry<String, String>(k, '$v')))}',
      load: () => _read(path, query: query, headers: headers),
    );
  }

  static bool _passing(ApiException e) => e.isOffline || e.statusCode == 429 || (e.statusCode >= 500 && e.statusCode != 501);

  Future<Map<String, Object?>> _read(String path, {Map<String, Object?>? query, Map<String, String>? headers}) async {
    final SnapshotStore? store = SnapshotStore.keeps(path) ? snapshots : null;
    final String key = Uri(path: path, queryParameters: query?.map((String k, Object? v) => MapEntry<String, String>(k, '$v'))).toString();
    for (int attempt = 0; ; attempt++) {
      try {
        final Map<String, Object?> body = await _request('GET', path, query: query, headers: headers);
        if (store != null) unawaited(store.save(key, body));
        return body;
      } on ApiException catch (e) {
        if (!_passing(e)) rethrow;
        // No connection or a used-up limit does not recover in a second; other problems often do.
        final bool again = !e.isOffline && e.statusCode != 429 && e.message != 'database_quota_exceeded';
        if (!again || attempt >= retryAfter.length) {
          final Map<String, Object?>? saved = await store?.read(key);
          if (saved != null) {
            _answers.forget(); // "Try again" must ask the server, not repeat this copy
            return saved;
          }
          rethrow;
        }
        await Future<void>.delayed(retryAfter[attempt]);
      }
    }
  }

  /// Changes that handle a missing connection themselves, or that nobody asked for.
  static final RegExp _quiet = RegExp(r'^/v1/(auth/|me/|notifications|assistant|patients/me/doses(/snooze)?$|emergency/sessions/.*(close|end))');

  Future<Map<String, Object?>> _change(
    String method,
    String path, {
    Object? data,
    Map<String, String>? headers,
  }) async {
    try {
      return await _request(method, path, data: data, headers: headers);
    } on ApiException catch (e) {
      final Future<bool> Function()? wait = waitForConnection;
      // Only when nothing was sent. A form with files can be read once, so it is not sent again.
      if (!e.isOffline || wait == null || data is FormData || _quiet.hasMatch(path) || !await wait()) rethrow;
      return _request(method, path, data: data, headers: headers);
    }
  }

  Future<Map<String, Object?>> postJson(
    String path, {
    Map<String, Object?>? body,
    String? idempotencyKey,
    Map<String, String>? headers,
  }) async {
    return _change('POST',
      path,
      data: body ?? const <String, Object?>{},
      headers: <String, String>{
        'Idempotency-Key': ?idempotencyKey,
        ...?headers,
      },
    );
  }

  Future<Map<String, Object?>> patchJson(
    String path, {
    required Map<String, Object?> body,
    Map<String, String>? headers,
  }) async {
    return _change('PATCH', path, data: body, headers: headers);
  }

  Future<Map<String, Object?>> putJson(
    String path, {
    required Map<String, Object?> body,
    Map<String, String>? headers,
  }) async {
    return _change('PUT', path, data: body, headers: headers);
  }

  Future<void> delete(String path, {Map<String, String>? headers}) async {
    await _change('DELETE', path, headers: headers);
  }

  Future<Map<String, Object?>> postMultipart(
    String path, {
    required FormData formData,
    required String idempotencyKey,
  }) async {
    return _change('POST',
      path,
      data: formData,
      headers: <String, String>{'Idempotency-Key': idempotencyKey},
    );
  }

  /// A picture or another file.
  Future<Uint8List> getBytes(String path) async {
    try {
      final Response<List<int>> r = await _dio.get<List<int>>(path, options: Options(responseType: ResponseType.bytes, headers: const <String, Object>{'Accept': '*/*'}));
      return Uint8List.fromList(r.data ?? const <int>[]);
    } on DioException catch (e) {
      final int status = e.response?.statusCode ?? 0;
      throw ApiException(statusCode: status, code: status == 0 ? 'NETWORK_OFFLINE' : 'INTERNAL_ERROR', message: 'file');
    }
  }

  /// A question that costs the server nothing: does it answer?
  Future<bool> isReachable() async {
    try {
      return (await _dio.get<Object?>('/v1/health', options: Options(receiveTimeout: const Duration(seconds: 6)))).statusCode == 200;
    } on DioException {
      return false;
    }
  }

  Future<Map<String, Object?>> _request(
    String method,
    String path, {
    Object? data,
    Map<String, Object?>? query,
    Map<String, String>? headers,
  }) async {
    try {
      final Response<Object?> response = await _dio.request<Object?>(
        path,
        data: data,
        queryParameters: query,
        options: Options(method: method, headers: headers),
      );
      if (method != 'GET') _answers.forget();
      final Object? raw = response.data;
      if (raw is Map<String, Object?>) {
        return raw;
      }
      if (raw is Map<Object?, Object?>) {
        return raw.map(
          (Object? k, Object? v) => MapEntry<String, Object?>(k.toString(), v),
        );
      }
      if (raw is String && raw.isNotEmpty) {
        final Object? decoded = jsonDecode(raw);
        if (decoded is Map<String, Object?>) {
          return decoded;
        }
      }
      return const <String, Object?>{};
    } on DioException catch (err) {
      if (err.error is SocketException ||
          err.type == DioExceptionType.connectionError ||
          err.type == DioExceptionType.connectionTimeout) {
        throw const ApiException(
          statusCode: 0,
          code: 'NETWORK_OFFLINE',
          message: 'No internet connection.',
        );
      }
      final int status = err.response?.statusCode ?? 500;
      final Object? body = err.response?.data;
      String code = 'INTERNAL_ERROR';
      String detail = 'Unexpected error.';
      String? requestId;
      String? title;
      List<ApiFieldError> fieldErrors = const <ApiFieldError>[];
      if (body is Map<Object?, Object?>) {
        code = body['code']?.toString() ?? code;
        title = body['title']?.toString();
        final Object? errs = body['errors'];
        if (errs is List<Object?>) {
          fieldErrors = errs
              .whereType<Map<Object?, Object?>>()
              .map(
                (Map<Object?, Object?> e) => ApiFieldError(
                  path: e['path']?.toString() ?? '',
                  code: e['code']?.toString() ?? '',
                  message: e['message']?.toString() ?? '',
                ),
              )
              .where((ApiFieldError e) => e.path.isNotEmpty)
              .toList();
        }
        detail =
            body['detail']?.toString() ?? body['title']?.toString() ?? detail;
        requestId = body['request_id']?.toString();
      }
      throw ApiException(
        statusCode: status,
        code: code,
        message: detail,
        requestId: requestId,
        title: title,
        fieldErrors: fieldErrors,
      );
    }
  }
}

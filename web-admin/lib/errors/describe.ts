import { ApiRequestError } from '@/lib/api/errors';
import { authErrorKey } from '@/lib/auth/portal';

/** Visual/semantic family of an error — drives the icon, colour and default advice. */
export type ErrorCategory =
  | 'network'
  | 'auth'
  | 'forbidden'
  | 'validation'
  | 'conflict'
  | 'notFound'
  | 'rateLimit'
  | 'maintenance'
  | 'server';

/** What the user can do next. Rendered as buttons/links by ProblemAlert. */
export type ErrorAction = 'retry' | 'login' | 'register' | 'home' | 'wait';

export interface FieldIssue {
  /** Request field path, e.g. `date_of_birth`. */
  field: string;
  /** Key in the `errors` namespace when the server sent a specific reason, else a generic issue key. */
  messageKey: string;
  /** `errors` = specific reason (e.g. dob_mismatch_with_national_id); `fieldIssue` = generic (tooShort…). */
  namespace: 'errors' | 'errorUi.fieldIssue';
}

export interface DescribedProblem {
  /** Candidate keys in the `errors` namespace, most specific first (callers pick the first that exists). */
  titleKeys: string[];
  category: ErrorCategory;
  actions: ErrorAction[];
  fieldIssues: FieldIssue[];
  requestId?: string;
  status?: number;
}

const BY_KEY: Record<string, { category: ErrorCategory; actions: ErrorAction[] }> = {
  // network / availability
  API_UNREACHABLE: { category: 'network', actions: ['retry'] },
  OFFLINE: { category: 'network', actions: ['retry'] },
  encryption_not_configured: { category: 'maintenance', actions: ['retry', 'home'] },
  backup_waits_for_reads: { category: 'maintenance', actions: ['home'] },
  database_quota_exceeded: { category: 'maintenance', actions: ['retry', 'home'] },
  INTERNAL_ERROR: { category: 'server', actions: ['retry'] },
  AI_SERVICE_UNAVAILABLE: { category: 'maintenance', actions: ['retry'] },
  FIREBASE_NOT_CONFIGURED: { category: 'maintenance', actions: ['home'] },
  // sign-in / session
  INVALID_CREDENTIALS: { category: 'auth', actions: ['register'] },
  TOO_MANY_ATTEMPTS: { category: 'rateLimit', actions: ['wait'] },
  RATE_LIMITED: { category: 'rateLimit', actions: ['wait'] },
  AUTH_TOKEN_MISSING: { category: 'auth', actions: ['login'] },
  AUTH_TOKEN_INVALID: { category: 'auth', actions: ['login'] },
  AUTH_TOKEN_EXPIRED: { category: 'auth', actions: ['login'] },
  AUTH_SESSION_REVOKED: { category: 'auth', actions: ['login'] },
  AUTH_MFA_REQUIRED: { category: 'auth', actions: ['login'] },
  AUTH_STEP_UP_REQUIRED: { category: 'auth', actions: ['login'] },
  PROFILE_NOT_FOUND: { category: 'auth', actions: ['register'] },
  email_already_registered: { category: 'conflict', actions: ['login'] },
  phone_already_registered: { category: 'conflict', actions: ['login'] },
  duplicate_national_id: { category: 'conflict', actions: ['login'] },
  USER_DISABLED: { category: 'forbidden', actions: ['home'] },
  ACCOUNT_SUSPENDED: { category: 'forbidden', actions: ['home'] },
  LICENSE_NOT_VALID: { category: 'forbidden', actions: ['home'] },
  RBAC_FORBIDDEN: { category: 'forbidden', actions: ['home'] },
  ACCESS_GRANT_REQUIRED: { category: 'forbidden', actions: [] },
  RESOURCE_NOT_FOUND: { category: 'notFound', actions: ['home'] },
  CONFLICT_VERSION: { category: 'conflict', actions: ['retry'] },
  VALIDATION_FAILED: { category: 'validation', actions: [] },
};

const CATEGORY_BY_STATUS = (status: number): ErrorCategory =>
  status === 401
    ? 'auth'
    : status === 403
      ? 'forbidden'
      : status === 404
        ? 'notFound'
        : status === 409
          ? 'conflict'
          : status === 422 || status === 400
            ? 'validation'
            : status === 429
              ? 'rateLimit'
              : status === 503
                ? 'maintenance'
                : 'server';

const DEFAULT_ACTIONS: Record<ErrorCategory, ErrorAction[]> = {
  network: ['retry'],
  auth: ['login'],
  forbidden: ['home'],
  validation: [],
  conflict: ['retry'],
  notFound: ['home'],
  rateLimit: ['wait'],
  maintenance: ['retry'],
  server: ['retry'],
};

function genericFieldIssue(code: string | undefined): string {
  switch (code) {
    case 'too_small':
      return 'tooShort';
    case 'too_big':
      return 'tooLong';
    case 'invalid_string':
    case 'invalid_enum_value':
    case 'invalid_date':
      return 'invalidFormat';
    case 'invalid_type':
      return 'required';
    case 'invalid_literal':
      return 'mustAccept';
    default:
      return 'invalid';
  }
}

/** Turns any thrown value into something the UI can explain and act on. */
export function describeProblem(error: unknown, hasErrorKey: (key: string) => boolean): DescribedProblem {
  const primary = authErrorKey(error);
  const api = error instanceof ApiRequestError ? error : null;
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;

  const titleKeys = [
    offline && (primary === 'API_UNREACHABLE' || primary === 'GENERIC') ? 'OFFLINE' : null,
    primary,
    api?.code ?? null,
    'GENERIC',
  ].filter((k): k is string => Boolean(k));
  const chosen = titleKeys.find((k) => hasErrorKey(k)) ?? 'GENERIC';

  const known = BY_KEY[chosen] ?? (api ? BY_KEY[api.code] : undefined);
  const category: ErrorCategory =
    known?.category ?? (api ? CATEGORY_BY_STATUS(api.status) : primary === 'API_UNREACHABLE' ? 'network' : 'server');
  const actions = known?.actions ?? DEFAULT_ACTIONS[category];

  const fieldIssues: FieldIssue[] = (api?.problem.errors ?? [])
    .filter((e) => typeof e.path === 'string' && e.path.length > 0)
    .map((e) => {
      const specific = typeof e.message === 'string' && /^[a-z_]+$/.test(e.message) && hasErrorKey(e.message);
      return specific
        ? { field: e.path, messageKey: e.message, namespace: 'errors' as const }
        : { field: e.path, messageKey: genericFieldIssue(e.code), namespace: 'errorUi.fieldIssue' as const };
    })
    // one line per field
    .filter((f, i, all) => all.findIndex((x) => x.field === f.field) === i);

  return {
    titleKeys: [chosen, ...titleKeys.filter((k) => k !== chosen)],
    category,
    actions,
    fieldIssues,
    ...(api?.problem.request_id ? { requestId: api.problem.request_id } : {}),
    ...(api ? { status: api.status } : {}),
  };
}

# Face models

| File | Task | Source | Licence | SHA-256 |
|---|---|---|---|---|
| `yunet_2023mar.onnx` | Face detection + 5 landmarks | [OpenCV Zoo](https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet) | MIT | `8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4` |
| `sface_2021dec_int8.onnx` | 128-d face embedding | [OpenCV Zoo](https://github.com/opencv/opencv_zoo/tree/main/models/face_recognition_sface) | Apache-2.0 | `2b0e941e6f16cc048c20aee0c8e31f569118f65d702914540f7bfdc14048d78a` |

`src/ai/biometrics/face-models.ts` refuses to load a file whose checksum differs from this table.
Replacing a model makes old templates incomparable: change `FACE_MODEL_VERSION` in the same commit, and
patients re-enrol.

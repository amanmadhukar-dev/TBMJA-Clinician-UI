/// <reference lib="webworker" />
/**
 * DICOM frame decoder worker.
 *
 * @cornerstonejs/dicom-image-loader creates this worker itself with
 * `new Worker(new URL(..., import.meta.url))` *inside node_modules*, which
 * Angular's esbuild builder does not bundle (404 in dev, missing in prod).
 * So the app owns the worker entry and the loader is pointed at it
 * (see CornerstoneEngine.init). The relative path is deliberate: the package
 * `exports` map doesn't expose this file.
 */
import '../../../../../node_modules/@cornerstonejs/dicom-image-loader/dist/esm/decodeImageFrameWorker.js';

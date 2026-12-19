// The bundled installer covers Windows x64 and Intel macOS.
// Apple Silicon can use a locally installed FFmpeg on PATH.
let binary='ffmpeg';
try {binary=(await import('@ffmpeg-installer/ffmpeg')).default.path;} catch {}
export default {path:binary};

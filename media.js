/**
 * CloseCall — ضغط الصورة على هاتف المستخدم وتحويلها إلى WebP قبل التخزين/الرفع.
 */
export async function compressImageToWebP(file, { maxWidth = 1080, quality = 0.72 } = {}) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxWidth / bitmap.width);
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, 0, 0, width, height);

  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          resolve(file);
          return;
        }
        const reader = new FileReader();
        reader.onloadend = () => resolve({ blob, dataUrl: reader.result, sizeKB: Math.round(blob.size / 1024) });
        reader.readAsDataURL(blob);
      },
      'image/webp',
      quality
    );
  });
}

/**
 * CloseCall — مسجل تعليق صوتي قصير (بحد أقصى 30 ثانية) بصيغة WebM/Opus خفيفة.
 */
export class ShortVoiceRecorder {
  constructor({ maxSeconds = 30, onTick = () => {}, onStop = () => {} } = {}) {
    this.maxSeconds = maxSeconds;
    this.onTick = onTick;
    this.onStop = onStop;
    this.mediaRecorder = null;
    this.chunks = [];
    this.timer = null;
    this.elapsed = 0;
  }

  async start() {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('المتصفح لا يدعم تسجيل الصوت.');
    }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
      ? 'audio/webm;codecs=opus'
      : 'audio/webm';

    this.chunks = [];
    this.elapsed = 0;
    this.mediaRecorder = new MediaRecorder(stream, {
      mimeType,
      audioBitsPerSecond: 24000
    });

    this.mediaRecorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) this.chunks.push(e.data);
    };

    this.mediaRecorder.onstop = () => {
      clearInterval(this.timer);
      stream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(this.chunks, { type: mimeType });
      const url = URL.createObjectURL(blob);
      this.onStop({
        blob,
        url,
        durationSeconds: Math.max(1, this.elapsed),
        sizeKB: Math.max(1, Math.round(blob.size / 1024))
      });
    };

    this.mediaRecorder.start();
    this.onTick(0);
    this.timer = setInterval(() => {
      this.elapsed += 1;
      this.onTick(this.elapsed);
      if (this.elapsed >= this.maxSeconds) {
        this.stop();
      }
    }, 1000);
  }

  stop() {
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
    }
  }
}

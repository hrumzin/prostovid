const form = document.querySelector("#download-form");
const urlInput = document.querySelector("#video-url");
const button = document.querySelector("#download-button");
const message = document.querySelector("#message");
const progressWrap = document.querySelector("#progress-wrap");
const progressBar = document.querySelector("#progress-bar");
const progressPercent = document.querySelector("#progress-percent");
const progressLabel = document.querySelector("#progress-label");

function setMessage(text, type = "") {
  message.textContent = text;
  message.className = `message ${type}`;
}
function setProgress(value, label) {
  progressWrap.hidden = false;
  progressBar.style.width = `${value}%`;
  progressPercent.textContent = `${value}%`;
  progressLabel.textContent = label;
}
function safeFilename(url, contentType) {
  try {
    const path = new URL(url).pathname;
    const last = decodeURIComponent(path.split("/").pop() || "");
    if (/\.(mp4|webm|mov|m4v|ogv|avi|mkv)$/i.test(last)) return last;
  } catch {}
  const ext = contentType.includes("webm") ? "webm" : contentType.includes("quicktime") ? "mov" : "mp4";
  return `prostovid-video.${ext}`;
}
function validHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch { return false; }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const url = urlInput.value.trim();
  if (!validHttpUrl(url)) {
    setMessage("Введи корректную ссылку, начинающуюся с http:// или https://.", "error");
    return;
  }

  button.disabled = true;
  button.textContent = "Загружаем…";
  setMessage("Подключаемся к источнику. Большие файлы могут занимать время.");
  setProgress(0, "Подключение…");

  try {
    // Браузер разрешает такое чтение только если сервер источника допускает CORS.
    const response = await fetch(url, { mode: "cors" });
    if (!response.ok) throw new Error(`Источник вернул ошибку HTTP ${response.status}.`);
    const type = response.headers.get("content-type") || "";
    if (type && !type.startsWith("video/") && !type.includes("octet-stream")) {
      throw new Error("По этой ссылке не найден прямой видеофайл. Нужна ссылка на сам файл, а не на страницу просмотра.");
    }

    const total = Number(response.headers.get("content-length")) || 0;
    let blob;
    if (response.body && response.body.getReader) {
      const reader = response.body.getReader();
      const chunks = [];
      let received = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        received += value.length;
        if (total) setProgress(Math.min(99, Math.round(received / total * 100)), "Скачивание…");
        else progressLabel.textContent = `Скачано ${Math.round(received / 1024 / 1024)} МБ`;
      }
      blob = new Blob(chunks, { type: type || "application/octet-stream" });
    } else {
      blob = await response.blob();
    }

    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = safeFilename(url, type);
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
    setProgress(100, "Готово");
    setMessage("Файл подготовлен. Проверь папку «Загрузки» на устройстве.", "success");
  } catch (error) {
    progressWrap.hidden = true;
    const isCors = error instanceof TypeError;
    setMessage(
      isCors
        ? "Браузер не получил доступ к файлу (часто это ограничение CORS источника). Попробуй прямую ссылку с другого разрешённого источника или скачай файл на сайте владельца."
        : (error.message || "Не удалось скачать файл."),
      "error"
    );
  } finally {
    button.disabled = false;
    button.innerHTML = '<span aria-hidden="true">↓</span> Скачать видео';
  }
});

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}

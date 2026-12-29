const form = document.querySelector("#extract-form");
const input = document.querySelector("#tweet-url");
const message = document.querySelector("#message");
const result = document.querySelector("#result");
const resultTitle = document.querySelector("#result-title");
const meta = document.querySelector("#meta");
const sourceTweetLink = document.querySelector("#source-tweet-link");
const videoList = document.querySelector("#video-list");
const submitButton = document.querySelector("#submit-button");
const submitSpinner = submitButton.querySelector(".btn-spinner");
const submitLabel = submitButton.querySelector(".btn-label");
const pasteButton = document.querySelector("#paste-button");
const resetButton = document.querySelector("#reset-button");
const template = document.querySelector("#video-card-template");
const API_BASE = "https://api.fxtwitter.com/2/status";

function extractStatusId(tweetUrl) {
  let parsed;
  try {
    parsed = new URL(tweetUrl);
  } catch {
    throw new Error("请输入完整的推文地址");
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!["x.com", "www.x.com", "twitter.com", "www.twitter.com"].includes(hostname)) {
    throw new Error("仅支持 x.com 或 twitter.com 的推文地址");
  }

  const match = parsed.pathname.match(/\/status\/(\d+)/);
  if (!match) {
    throw new Error("地址里没有找到推文编号");
  }

  return match[1];
}

function setMessage(text, type = "") {
  if (!text) {
    message.textContent = "";
    message.className = "status-banner hidden";
    return;
  }
  message.textContent = text;
  message.className = `status-banner${type ? ` ${type}` : ""}`;
}

function setLoading(isLoading) {
  submitButton.disabled = isLoading;
  submitSpinner.classList.toggle("hidden", !isLoading);
  submitLabel.textContent = isLoading ? "解析中..." : "提取视频";
}

async function copyText(text, button, originalLabel) {
  let copied = false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      copied = true;
    }
  } catch {
    copied = false;
  }

  if (!copied) {
    const helper = document.createElement("textarea");
    helper.value = text;
    helper.setAttribute("readonly", "");
    helper.style.position = "fixed";
    helper.style.opacity = "0";
    helper.style.pointerEvents = "none";
    document.body.append(helper);
    helper.select();
    helper.setSelectionRange(0, text.length);
    try {
      copied = document.execCommand("copy");
    } catch {
      copied = false;
    }
    helper.remove();
  }

  button.textContent = copied ? "已复制 ✓" : "复制失败";
  if (copied) {
    button.classList.add("copied");
  }

  window.setTimeout(() => {
    button.textContent = originalLabel;
    button.classList.remove("copied");
  }, 1400);
}

function formatDuration(seconds) {
  if (!seconds || Number.isNaN(seconds)) {
    return "";
  }

  const total = Math.round(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remainSeconds = total % 60;
  const pad = (value) => String(value).padStart(2, "0");

  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(remainSeconds)}`;
  }
  return `${pad(minutes)}:${pad(remainSeconds)}`;
}

function formatBitrate(bitrate) {
  if (!bitrate) {
    return "码率未知";
  }
  return `${Math.round(bitrate / 1000)} kbps`;
}

function pickMp4Variants(video) {
  const sourceVariants = Array.isArray(video.formats) && video.formats.length > 0
    ? video.formats
    : Array.isArray(video.variants)
      ? video.variants
      : [];

  const mp4Variants = sourceVariants
    .map((item) => ({
      url: item.url,
      bitrate: item.bitrate ?? 0,
      width: item.width ?? null,
      height: item.height ?? null,
      contentType: item.content_type || item.container || ""
    }))
    .filter((item) => typeof item.url === "string" && (item.url.includes(".mp4") || item.contentType.includes("mp4")))
    .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));

  if (mp4Variants.length === 0 && typeof video.url === "string" && video.url.includes(".mp4")) {
    mp4Variants.push({
      url: video.url,
      bitrate: 0,
      width: video.width ?? null,
      height: video.height ?? null,
      contentType: "video/mp4"
    });
  }

  return mp4Variants;
}

function createVariantItem(variant, isBest) {
  const li = document.createElement("li");
  li.className = "variant-row";

  const info = document.createElement("div");
  info.className = "variant-info";

  const topLine = document.createElement("div");
  topLine.className = "quality-top";

  const mainText = document.createElement("span");
  mainText.className = "quality-main";
  mainText.textContent = variant.width && variant.height
    ? `${variant.width} × ${variant.height}`
    : "MP4 视频";
  topLine.append(mainText);

  if (isBest) {
    const pill = document.createElement("span");
    pill.className = "best-pill";
    pill.textContent = "最高画质";
    topLine.append(pill);
  }

  const subText = document.createElement("span");
  subText.className = "quality-sub";
  subText.textContent = formatBitrate(variant.bitrate);

  info.append(topLine, subText);

  const actions = document.createElement("div");
  actions.className = "row-actions";

  const copyBtn = document.createElement("button");
  copyBtn.type = "button";
  copyBtn.className = "row-btn";
  copyBtn.textContent = "复制";
  copyBtn.addEventListener("click", () => copyText(variant.url, copyBtn, "复制"));

  const openLink = document.createElement("a");
  openLink.className = "row-btn";
  openLink.href = variant.url;
  openLink.target = "_blank";
  openLink.rel = "noreferrer";
  openLink.textContent = "打开";

  actions.append(copyBtn, openLink);
  li.append(info, actions);
  return li;
}

function normalizeVideo(video, index, source) {
  const variants = pickMp4Variants(video);
  if (variants.length === 0) {
    return null;
  }

  const bestVariant = variants[0];
  return {
    id: video.id || `${source}-${index + 1}`,
    source,
    title: `${source === "quote" ? "引用推文" : "推文"}视频 ${index + 1}`,
    thumbnailUrl: video.thumbnail_url || "",
    durationSeconds: video.duration ?? null,
    width: video.width ?? bestVariant.width ?? null,
    height: video.height ?? bestVariant.height ?? null,
    directUrl: bestVariant.url,
    variants
  };
}

function collectVideos(tweet) {
  const currentVideos = (tweet?.media?.videos || [])
    .map((video, index) => normalizeVideo(video, index, "tweet"))
    .filter(Boolean);
  const quoteVideos = (tweet?.quote?.media?.videos || [])
    .map((video, index) => normalizeVideo(video, index, "quote"))
    .filter(Boolean);

  const allVideos = [...currentVideos, ...quoteVideos];
  if (allVideos.length === 0) {
    throw new Error("这条推文里没有可下载的视频");
  }

  return allVideos;
}

async function fetchTweetVideos(tweetUrl) {
  const statusId = extractStatusId(tweetUrl);
  const response = await fetch(`${API_BASE}/${statusId}`, {
    headers: {
      Accept: "application/json"
    }
  });

  if (!response.ok) {
    throw new Error(`解析服务返回异常：${response.status}`);
  }

  const payload = await response.json();
  const tweet = payload?.status || payload?.tweet;
  if (payload?.code !== 200 || !tweet) {
    throw new Error(payload?.message || "解析服务没有返回有效结果");
  }

  return {
    statusId,
    tweetUrl: tweet.url || tweetUrl,
    author: tweet.author?.screen_name || "",
    authorName: tweet.author?.name || "",
    text: tweet.text || "",
    createdAt: tweet.created_at || "",
    videos: collectVideos(tweet)
  };
}

function renderVideos(payload) {
  const authorText = payload.author
    ? `${payload.authorName ? `${payload.authorName}（@${payload.author}）` : `@${payload.author}`}`
    : "未知作者";
  const parts = [authorText, `编号 ${payload.statusId}`];
  if (payload.createdAt) {
    parts.push(payload.createdAt);
  }
  meta.textContent = parts.join(" · ");
  resultTitle.textContent = `解析到 ${payload.videos.length} 条视频`;

  if (payload.tweetUrl) {
    sourceTweetLink.href = payload.tweetUrl;
    sourceTweetLink.classList.remove("hidden");
  } else {
    sourceTweetLink.classList.add("hidden");
  }

  videoList.innerHTML = "";
  payload.videos.forEach((video) => {
    const fragment = template.content.cloneNode(true);
    const thumb = fragment.querySelector(".thumb");
    const durationTag = fragment.querySelector(".duration-tag");
    const sourceTag = fragment.querySelector(".source-tag");
    const title = fragment.querySelector(".video-title");
    const videoMeta = fragment.querySelector(".video-meta");
    const variantList = fragment.querySelector(".variant-list");

    thumb.src = video.thumbnailUrl || "";
    thumb.alt = `${video.title} 封面`;

    const durationText = formatDuration(video.durationSeconds);
    if (durationText) {
      durationTag.textContent = durationText;
      durationTag.classList.remove("hidden");
    }

    sourceTag.textContent = video.source === "quote" ? "引用推文" : "原推文";
    title.textContent = video.title;

    const metaParts = [];
    if (video.width && video.height) {
      metaParts.push(`${video.width} × ${video.height}`);
    }
    metaParts.push(`${video.variants.length} 种清晰度`);
    videoMeta.textContent = metaParts.join(" · ");

    video.variants.forEach((variant, index) => {
      variantList.append(createVariantItem(variant, index === 0));
    });

    videoList.append(fragment);
  });
  result.classList.remove("hidden");
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const url = input.value.trim();
  if (!url) {
    setMessage("请先输入推文地址", "error");
    input.focus();
    return;
  }

  input.blur();
  setLoading(true);
  result.classList.add("hidden");
  setMessage("正在解析视频信息，请稍候...");

  try {
    const payload = await fetchTweetVideos(url);
    renderVideos(payload);
    setMessage("解析成功，可在下方清晰度清单中复制或打开直链。", "success");
    result.scrollIntoView({ behavior: "smooth", block: "nearest" });
  } catch (error) {
    const text = error instanceof Error ? error.message : "解析失败";
    setMessage(text, "error");
  } finally {
    setLoading(false);
  }
});

pasteButton.addEventListener("click", async () => {
  try {
    const text = (await navigator.clipboard.readText()).trim();
    if (!text) {
      setMessage("剪贴板里没有内容", "error");
      return;
    }
    input.value = text;
    setMessage("");
    input.focus();
  } catch {
    setMessage("无法自动读取剪贴板，请长按输入框手动粘贴。", "error");
    input.focus();
  }
});

resetButton.addEventListener("click", () => {
  input.value = "";
  result.classList.add("hidden");
  videoList.innerHTML = "";
  meta.textContent = "";
  sourceTweetLink.classList.add("hidden");
  setMessage("");
  input.focus();
});

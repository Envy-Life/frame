(function () {
  "use strict";

  const imgA = document.getElementById("imgA");
  const imgB = document.getElementById("imgB");
  const errorEl = document.getElementById("error");

  let playlist = [];
  let index = 0;
  let activeImg = imgA;
  let nextImg = imgB;
  let fadeMs = 1000;
  let intervalMs = 30000;
  let timer = null;

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  async function fetchPlaylist() {
    try {
      const res = await fetch("/api/playlist");
      const data = await res.json();
      fadeMs = data.fadeMs || 1000;
      intervalMs = (data.secondsPerImage || 30) * 1000;

      imgA.style.transitionDuration = fadeMs + "ms";
      imgB.style.transitionDuration = fadeMs + "ms";

      let images = data.images || [];
      if (data.shuffle) images = shuffle(images.slice());

      return images;
    } catch (err) {
      console.error("Failed to fetch playlist:", err);
      return [];
    }
  }

  function preloadImage(src) {
    return new Promise(function (resolve) {
      const img = new Image();
      img.onload = function () { resolve(true); };
      img.onerror = function () { resolve(false); };
      img.src = src;
    });
  }

  async function showNext() {
    if (playlist.length === 0) return;

    if (index >= playlist.length) {
      // Refetch playlist at end of cycle to pick up changes
      playlist = await fetchPlaylist();
      index = 0;
      if (playlist.length === 0) {
        errorEl.style.display = "block";
        return;
      }
    }

    const src = playlist[index];
    index++;

    await preloadImage(src);

    nextImg.src = src;
    // Force reflow so transition fires
    void nextImg.offsetWidth;

    activeImg.classList.remove("active");
    nextImg.classList.add("active");

    // Swap references
    const tmp = activeImg;
    activeImg = nextImg;
    nextImg = tmp;
  }

  async function start() {
    playlist = await fetchPlaylist();

    if (playlist.length === 0) {
      errorEl.style.display = "block";
      // Retry every 10 seconds
      setTimeout(start, 10000);
      return;
    }

    errorEl.style.display = "none";
    index = 0;

    // Show first image immediately
    await showNext();

    // Clear any existing timer
    if (timer) clearInterval(timer);
    timer = setInterval(showNext, intervalMs);
  }

  // Poll for config/playlist changes every 60s
  setInterval(async function () {
    const newPlaylist = await fetchPlaylist();
    if (JSON.stringify(newPlaylist) !== JSON.stringify(playlist)) {
      playlist = newPlaylist;
      index = 0;
      if (timer) clearInterval(timer);
      timer = setInterval(showNext, intervalMs);
    }
  }, 60000);

  start();
})();

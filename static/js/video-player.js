function setupVideoPlayer(player, { loadSource, timeScale = () => 1, comparison = false, audioControls = !comparison, autoplay = true, visibilityTarget, labelText } = {}) {
  const video = player.querySelector('video');
  const poster = player.querySelector('.gallery-start');
  if (!video.canPlayType('video/mp4')) return;

  player.append(document.querySelector('#video-player-controls').content.cloneNode(true));
  const controls = player.querySelector('.player-controls');
  const play = player.querySelector('.player-play');
  const time = player.querySelector('.player-time');
  const seek = player.querySelector('.player-seek');
  const sound = player.querySelector('.player-sound');
  const volume = player.querySelector('.player-volume');
  const speed = player.querySelector('.player-speed');
  const fullscreen = player.querySelector('.player-fullscreen');
  const error = player.querySelector('.player-error');

  const name = labelText || (comparison ? 'comparison' : 'teaser');
  controls.setAttribute('aria-label', name + ' playback');
  seek.setAttribute('aria-label', 'Seek through ' + name);
  speed.setAttribute('aria-label', name + ' playback speed');
  error.querySelector('a').href = poster?.href || video.src;
  sound.hidden = volume.hidden = !audioControls;
  speed.hidden = comparison; // Comparison films share the gallery speed selector.

  function label(button, name) {
    button.setAttribute('aria-label', name);
    button.title = name;
  }

  function clock(seconds) {
    return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
  }

  function syncTime() {
    if (!Number.isFinite(video.duration) || video.duration <= 0) {
      time.textContent = '0:00';
      seek.disabled = true;
      seek.value = 0;
      seek.removeAttribute('aria-valuetext');
      seek.style.removeProperty('--fill');
      return;
    }
    const factor = timeScale();
    const position = clock(video.currentTime * factor);
    const duration = clock(video.duration * factor);
    time.textContent = position + ' / ' + duration;
    seek.disabled = false;
    seek.max = video.duration * factor;
    seek.value = video.currentTime * factor;
    seek.setAttribute('aria-valuetext', position + ' of ' + duration);
    seek.style.setProperty('--fill', (100 * video.currentTime / video.duration) + '%');
  }

  function syncPlay() {
    const playing = !video.paused && !video.ended;
    player.classList.toggle('is-playing', playing);
    label(play, (playing ? 'Pause ' : video.ended ? 'Replay ' : 'Play ') + name);
  }

  let manuallyPaused = false;
  let inView = false;
  function start(automatic = false) {
    if (!automatic) manuallyPaused = false;
    video.classList.remove('awaiting-play');
    if (!video.hasAttribute('src')) {
      if (loadSource) loadSource();
      else video.src = poster.href;
    } else if (video.error) video.load();
    if (video.ended) video.currentTime = 0;
    error.hidden = true;
    video.play().catch(reason => {
      if (automatic && reason.name === 'NotAllowedError') return;
      if (reason.name !== 'AbortError' && video.paused && video.hasAttribute('src')) error.hidden = false;
    });
  }

  function togglePlay() {
    if (video.paused || video.ended) start();
    else {
      manuallyPaused = true;
      video.pause();
    }
  }

  poster?.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    togglePlay();
  });
  play.addEventListener('click', togglePlay);
  video.addEventListener('click', togglePlay);
  video.addEventListener('playing', () => {
    if (document.activeElement === poster) play.focus({preventScroll: true});
    if (poster) poster.hidden = true;
    error.hidden = true;
  });
  video.addEventListener('loadstart', () => { error.hidden = true; });
  video.addEventListener('error', () => { error.hidden = !video.error; });
  for (const event of ['play', 'pause', 'ended']) video.addEventListener(event, syncPlay);
  for (const event of ['durationchange', 'timeupdate', 'seeked', 'emptied']) video.addEventListener(event, syncTime);
  seek.addEventListener('input', () => { video.currentTime = Number(seek.value) / timeScale(); });
  seek.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    video.currentTime = Math.max(0, Math.min(video.duration, video.currentTime + (event.key === 'ArrowLeft' ? -5 : 5) / timeScale()));
  });

  // Some media backends report the previous gain until playback resumes.
  let requestedVolume = null;
  function syncSound() {
    if (requestedVolume !== null && Math.abs(video.volume - requestedVolume) < .001) requestedVolume = null;
    const level = requestedVolume ?? video.volume;
    const muted = video.muted || level === 0;
    player.classList.toggle('is-muted', muted);
    label(sound, muted ? 'Unmute' : 'Mute');
    volume.value = video.muted ? 0 : level;
    const percent = Math.round(Number(volume.value) * 100) + '%';
    volume.style.setProperty('--fill', percent);
    volume.setAttribute('aria-valuetext', percent);
  }
  sound.addEventListener('click', () => {
    if ((requestedVolume ?? video.volume) === 0) {
      requestedVolume = 1;
      video.volume = requestedVolume;
      video.muted = false;
    } else video.muted = !video.muted;
    syncSound();
  });
  volume.addEventListener('input', () => {
    const level = Number(volume.value);
    requestedVolume = level;
    if (video.muted) video.muted = false;
    video.volume = level;
    syncSound();
  });
  video.addEventListener('volumechange', syncSound);
  video.addEventListener('playing', () => {
    if (requestedVolume !== null) video.volume = requestedVolume;
    syncSound();
  });
  speed.addEventListener('change', () => {
    video.defaultPlaybackRate = video.playbackRate = Number(speed.value);
  });
  video.addEventListener('ratechange', () => { speed.value = String(video.playbackRate); });

  const enter = player.requestFullscreen || player.webkitRequestFullscreen;
  const exit = document.exitFullscreen || document.webkitExitFullscreen;
  function syncFullscreen() {
    const active = (document.fullscreenElement || document.webkitFullscreenElement) === player || video.webkitDisplayingFullscreen;
    fullscreen.hidden = !((enter && (document.fullscreenEnabled || document.webkitFullscreenEnabled)) || video.webkitSupportsFullscreen);
    player.classList.toggle('is-fullscreen', Boolean(active));
    label(fullscreen, active ? 'Exit fullscreen' : 'Enter fullscreen');
  }
  fullscreen.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement || document.webkitFullscreenElement) await exit.call(document);
      else if (video.webkitDisplayingFullscreen) video.webkitExitFullscreen();
      else if (enter && (document.fullscreenEnabled || document.webkitFullscreenEnabled)) await enter.call(player);
      else video.webkitEnterFullscreen();
    } catch {
      // Fullscreen can be denied by the host page. Inline playback stays usable.
      syncFullscreen();
    }
  });
  for (const event of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(event, syncFullscreen);
  for (const event of ['loadedmetadata', 'webkitbeginfullscreen', 'webkitendfullscreen']) video.addEventListener(event, syncFullscreen);

  syncPlay();
  syncTime();
  syncSound();
  syncFullscreen();
  video.controls = false;
  if (poster) poster.tabIndex = -1; // The Play button provides the same action for keyboard users.
  controls.hidden = false;
  player.classList.add('has-custom-controls');

  if (autoplay && 'IntersectionObserver' in window) {
    function syncAutoplay() {
      if (!inView || document.hidden || player.hidden) {
        if (!video.paused) video.pause();
      } else if (!manuallyPaused && video.paused && !video.ended) {
        start(true);
      }
    }
    // Start as the picture enters view. Keep playing until it scrolls fully out.
    const threshold = comparison ? 0.25 : 0;
    const observer = new IntersectionObserver(entries => {
      const entry = entries[entries.length - 1];
      const visible = entry.isIntersecting && (inView || entry.intersectionRatio >= threshold);
      if (visible === inView) return;
      inView = visible;
      syncAutoplay();
    }, {threshold: comparison ? [0, threshold] : 0});
    observer.observe(visibilityTarget || player.querySelector('.player-picture'));
    document.addEventListener('visibilitychange', syncAutoplay);
  }
  return start;
}

setupVideoPlayer(document.querySelector('#overview-video .media-player'));
for (const player of document.querySelectorAll('[data-research-player]')) {
  const grid = player.closest('.timelapse-grid');
  const video = player.querySelector('video');
  setupVideoPlayer(player, {autoplay: Boolean(grid), audioControls: player.dataset.researchPlayer !== 'silent', visibilityTarget: grid, labelText: video.getAttribute('aria-label')});
  const details = player.closest('details');
  details?.addEventListener('toggle', () => { if (!details.open) video.pause(); });
}

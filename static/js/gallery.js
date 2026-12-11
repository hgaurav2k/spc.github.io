(function () {
  const gallery = document.getElementById('task-gallery');
  const prev = document.getElementById('gallery-prev');
  const next = document.getElementById('gallery-next');
  const taskNav = document.getElementById('gallery-task-nav');
  const playback = document.getElementById('gallery-playback');
  const speed = document.getElementById('gallery-speed');
  const advance = document.getElementById('gallery-advance');
  const originalSources = new Map();
  if (!gallery || !prev || !next || !playback || !speed || !advance) return;
  const slides = [...gallery.querySelectorAll('.task-slide')];
  if (!slides.length) return;
  const videos = [...document.querySelectorAll('video')];
  const recordings = slides.map(slide => slide.querySelector('video'));
  if (!recordings[0].canPlayType('video/mp4')) return;
  const startPlayback = new Map();
  const taskButtons = [];

  function metricRow(label, values, maximum, displayValue = values) {
    const row = document.createElement('span');
    row.className = 'gallery-metric';
    const heading = document.createElement('span');
    heading.textContent = label;
    const bars = document.createElement('span');
    bars.className = 'gallery-metric-bars';
    bars.setAttribute('aria-hidden', 'true');
    for (const value of values.split(' → ')) {
      const bar = document.createElement('span');
      bar.style.width = 100 * parseFloat(value) / maximum + '%';
      bars.append(bar);
    }
    const numbers = document.createElement('span');
    numbers.className = 'gallery-metric-values';
    numbers.textContent = displayValue;
    row.append(heading, bars, numbers);
    return row;
  }

  slides.forEach((slide, i) => {
    const title = slide.querySelector('.task-slide-title').textContent;
    if (taskNav) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = slide.id + '-tab';
      btn.className = 'gallery-task-btn';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-controls', slide.id);
      btn.setAttribute('aria-label', title);
      btn.setAttribute('aria-describedby', slide.id + '-results');
      const name = document.createElement('span');
      name.textContent = title;
      const results = document.createElement('span');
      results.className = 'gallery-task-results';
      results.id = slide.id + '-results';
      results.append(
        metricRow('Throughput', slide.dataset.throughput, 3, slide.dataset.gain),
        metricRow('Success rate', slide.dataset.success, 100)
      );
      btn.append(name, results);
      slide.setAttribute('role', 'tabpanel');
      slide.setAttribute('aria-labelledby', btn.id);
      btn.addEventListener('click', () => select(i, true));
      taskNav.appendChild(btn);
      taskButtons.push(btn);
    }
  });

  let current = 0;

  const fileSpeeds = new WeakMap();
  const pendingSeeks = new WeakMap();
  const unavailable = new Set();
  const playbackRequested = new WeakSet();

  function applySpeed(video, rate) {
    const original = originalSources.get(video);
    const previousFactor = fileSpeeds.get(video) ?? 1;
    let factor = 1, source = original;
    if (video.hasAttribute('data-fast-playback')) {
      for (const speedup of [8, 4, 3]) {
        const file = original.replace(/\.mp4(?=[?#]|$)/, '-' + speedup + 'x-60fps.mp4');
        if (rate >= speedup && !unavailable.has(file)) {
          factor = speedup;
          source = file;
          break;
        }
      }
    }
    const nativeRate = rate / factor;
    video.defaultPlaybackRate = nativeRate;
    if (video.getAttribute('src') !== source) {
      // Store positions in original recording seconds, even across rapid switches.
      const position = pendingSeeks.get(video) ?? video.currentTime * previousFactor;
      const playing = !video.ended && (!video.paused ||
        (video.error && video === recordings[current] && playbackRequested.has(video)));
      const loaded = video.readyState > 0;
      if (position > 0) {
        pendingSeeks.set(video, position);
        video.preload = 'metadata';
      }
      fileSpeeds.set(video, factor);
      video.src = source;
      if (loaded || playing) video.load();
      if (playing) startPlayback.get(video)();
    }
    if (video.playbackRate !== nativeRate) video.playbackRate = nativeRate;
  }
  recordings.forEach(video => {
    video.addEventListener('play', () => playbackRequested.add(video));
    video.addEventListener('pause', () => {
      if (!video.error) playbackRequested.delete(video);
    });
    video.addEventListener('loadedmetadata', () => {
      if (!pendingSeeks.has(video)) return;
      video.currentTime = Math.min(pendingSeeks.get(video) / fileSpeeds.get(video), video.duration);
      pendingSeeks.delete(video);
    });
    video.addEventListener('error', () => {
      const source = video.getAttribute('src');
      if (!source || source === originalSources.get(video) || unavailable.has(source)) return;
      unavailable.add(source);
      applySpeed(video, Number(speed.value));
    });
  });
  function setSpeed(rate) {
    const video = recordings[current];
    if (video.hasAttribute('src')) applySpeed(video, rate);
  }
  speed.addEventListener('change', () => setSpeed(Number(speed.value)));
  playback.hidden = false;
  gallery.parentElement.classList.add('has-controls');

  function setActive(index) {
    const previous = recordings[current];
    if (index !== current && previous.hasAttribute('src')) {
      // Release the hidden decoder. Restore its position if this task is selected again.
      if (!previous.ended && previous.currentTime > 0 && !pendingSeeks.has(previous)) {
        pendingSeeks.set(previous, previous.currentTime * (fileSpeeds.get(previous) ?? 1));
      }
      previous.pause();
      previous.removeAttribute('src');
      previous.load();
      previous.classList.add('awaiting-play');
      previous.nextElementSibling.hidden = false;
    }
    current = index;
    slides[index].querySelector('.player-fullscreen').before(playback);
    slides.forEach((slide, i) => {
      slide.classList.toggle('is-active', i === index);
      slide.hidden = i !== index;
      const video = recordings[i];
      video.tabIndex = -1;
      if (taskButtons[i]) {
        taskButtons[i].setAttribute('aria-selected', i === index ? 'true' : 'false');
        taskButtons[i].tabIndex = i === index ? 0 : -1;
      }
    });
    setSpeed(Number(speed.value));
    prev.disabled = next.disabled = slides.length === 1;
  }

  let endTransition;
  function slidePicture(previous, nextSlide, direction) {
    endTransition?.();
    if (!direction || !nextSlide.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // Capture the visible frame before setActive releases the outgoing decoder.
    const poster = previous.nextElementSibling;
    const source = poster.hidden ? previous : poster.querySelector('img');
    const width = source.videoWidth || source.naturalWidth;
    const height = source.videoHeight || source.naturalHeight;
    if (!width || !height || (source === previous && previous.readyState < 2)) return;
    const snapshot = document.createElement('canvas');
    snapshot.className = 'gallery-snapshot';
    snapshot.setAttribute('aria-hidden', 'true');
    snapshot.width = Math.min(width, 1600);
    snapshot.height = Math.round(snapshot.width * height / width);
    const context = snapshot.getContext('2d');
    if (!context) return;
    try {
      context.drawImage(source, 0, 0, snapshot.width, snapshot.height);
    } catch {
      // A decoder can release the final frame on exit from mobile fullscreen.
      return;
    }

    const picture = nextSlide.querySelector('.player-picture');
    const timing = {duration: 300, easing: 'cubic-bezier(.32, 0, .18, 1)'};
    const offset = amount => ({transform: 'translateX(' + amount + '%)'});
    const incoming = [...picture.children].map(el => el.animate([offset(direction * 100), offset(0)], timing));
    picture.append(snapshot);
    const outgoing = snapshot.animate([offset(0), offset(-direction * 100)], timing);
    endTransition = () => {
      outgoing.onfinish = null;
      outgoing.cancel();
      incoming.forEach(animation => animation.cancel());
      snapshot.remove();
      endTransition = null;
    };
    outgoing.onfinish = endTransition;
  }

  function select(index, autoplay, direction = Math.sign(index - current)) {
    if (index < 0 || index >= slides.length) return;
    const slide = slides[index];
    if (location.hash !== '#' + slide.id && slides.some(item => '#' + item.id === location.hash)) {
      history.replaceState(history.state, '', '#' + slide.id);
    }
    if (index !== current) slidePicture(recordings[current], slide, direction);
    setActive(index);
    if (autoplay) startPlayback.get(recordings[index])();
  }

  function adjacent(direction) {
    return (current + direction + slides.length) % slides.length;
  }

  function navigateByKey(event) {
    const tab = event.target.getAttribute('role') === 'tab';
    if (event.target !== gallery && !tab) return; // Keep native video seeking and controls.
    const dest = {ArrowRight: adjacent(1), ArrowLeft: adjacent(-1), Home: 0, End: slides.length - 1}[event.key];
    if (dest === undefined) return;
    event.preventDefault();
    const direction = {ArrowLeft: -1, ArrowRight: 1}[event.key];
    select(dest, false, direction);
    if (tab) taskButtons[dest].focus({preventScroll: true});
  }
  gallery.addEventListener('keydown', navigateByKey);
  taskNav?.addEventListener('keydown', navigateByKey);
  prev.addEventListener('click', () => select(adjacent(-1), true, -1));
  next.addEventListener('click', () => select(adjacent(1), true, 1));

  videos.forEach(video => {
    video.addEventListener('play', () => {
      if (video.paused) return;
      const slide = video.closest('.task-slide');
      if (slide && slide !== slides[current]) return;
      const pair = video.closest('.behavior-pair, .timelapse-grid');
      videos.forEach(other => {
        if (other !== video && !other.paused && !pair?.contains(other)) other.pause();
      });
    });
  });

  slides.forEach((slide, i) => {
    const video = recordings[i];
    originalSources.set(video, video.nextElementSibling.getAttribute('href'));
    video.classList.add('awaiting-play');
    startPlayback.set(video, setupVideoPlayer(slide, {
      comparison: true,
      loadSource: () => applySpeed(video, Number(speed.value)),
      timeScale: () => fileSpeeds.get(video) ?? 1
    }));
    video.addEventListener('ratechange', () => {
      const rate = video.playbackRate * (fileSpeeds.get(video) ?? 1);
      if (i !== current || rate <= 0 || rate === Number(speed.value)) return;
      if (![...speed.options].some(option => Number(option.value) === rate)) {
        speed.add(new Option(rate + '×', String(rate)));
      }
      speed.value = String(rate);
      setSpeed(rate);
    });
    video.addEventListener('ended', () => {
      if (!advance.checked || i !== current) return;
      const dest = adjacent(1);
      if (document.fullscreenElement === slide) document.exitFullscreen().catch(() => {});
      else if (document.webkitFullscreenElement === slide) document.webkitExitFullscreen();
      else if (video.webkitDisplayingFullscreen) video.webkitExitFullscreen?.();
      pendingSeeks.delete(recordings[dest]);
      recordings[dest].currentTime = 0;
      select(dest, true, 1);
    });
  });

  // Keep swipe navigation without putting native video layers in a horizontal scroller.
  let touchStart;
  gallery.addEventListener('touchstart', event => {
    const touch = event.touches[0];
    touchStart = event.touches.length === 1 && event.target.closest('.task-video-slot') ? touch : null;
  }, {passive: true});
  gallery.addEventListener('touchcancel', () => { touchStart = null; });
  gallery.addEventListener('touchend', event => {
    if (!touchStart) return;
    const dx = event.changedTouches[0].clientX - touchStart.clientX;
    const dy = event.changedTouches[0].clientY - touchStart.clientY;
    touchStart = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) {
      const direction = dx < 0 ? 1 : -1;
      select(adjacent(direction), false, direction);
    }
  }, {passive: true});

  function selectLinkedTask(animate = true) {
    const index = slides.findIndex(slide => '#' + slide.id === location.hash);
    if (index < 0) return false;
    select(index, false, animate ? Math.sign(index - current) : 0);
    return true;
  }
  if (!selectLinkedTask(false)) setActive(0);
  window.addEventListener('hashchange', () => {
    if (location.hash !== '#' + slides[current].id && selectLinkedTask()) {
      slides[current].scrollIntoView({block: 'nearest'});
    }
  });
})();

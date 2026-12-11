for (const study of document.querySelectorAll('.behavior-study')) {
  const videos = [...study.querySelectorAll('video')];
  const play = study.querySelector('[data-pair-play]');
  const subject = study.querySelector('h3').textContent;
  let resumeTogether = false;
  updateButton();
  play.hidden = false;

  function updateButton() {
    const playing = videos.some(video => !video.paused && !video.ended);
    if (playing || videos.every(video => video.ended)) resumeTogether = false;
    play.textContent = playing ? 'Pause both' : resumeTogether ? 'Resume' : 'Play both';
    play.setAttribute('aria-label', play.textContent + ' · ' + subject);
  }
  for (const video of videos) {
    for (const event of ['play', 'pause', 'ended']) video.addEventListener(event, updateButton);
  }
  play.addEventListener('click', () => {
    if (videos.some(video => !video.paused)) {
      resumeTogether = true;
      videos.forEach(video => video.pause());
      return;
    }
    const resume = resumeTogether;
    resumeTogether = false;
    for (const video of videos) {
      if (resume && video.ended) continue;
      if (!resume) video.currentTime = 0;
      video.play().catch(updateButton);
    }
  });
}

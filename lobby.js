
const booking     = JSON.parse(localStorage.getItem('currentBooking') || '{}');
const patientData = JSON.parse(localStorage.getItem('patientData')    || '{}');



const sessionType = booking.type || 'video';
const isAudio     = sessionType === 'audio';

let micOn = true;
let camOn = !isAudio;



function getInits(name, fb) {
  if (!name) return fb;
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase() || fb;
}



function setCheck(dotId, statusId, state, label) {
  const dot = document.getElementById(dotId);
  dot.className = 'check-dot ' + state;
  dot.innerHTML = state === 'ok'
    ? '<i class="fas fa-check" style="font-size:.55rem;"></i>'
    : state === 'warn'
    ? '<i class="fas fa-exclamation" style="font-size:.55rem;"></i>'
    : '<i class="fas fa-circle"></i>';
  document.getElementById(statusId).textContent = label;
}



function setSessionFormat() {
  if (!isAudio) return;
  const formatEl = document.getElementById('sessionFormat');
  if (formatEl) formatEl.textContent = 'Audio call';
  const typeRow = document.getElementById('sessionTypeRow');
  if (typeRow) typeRow.querySelector('i').className = 'fas fa-headphones';
}



function setSessionTime() {
  const el = document.getElementById('sessionTime');
  if (el) {
    el.textContent = new Date().toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit'
    });
  }
}


function toggleMic() {
  micOn = !micOn;

  /* Controls card toggle button */
  const micToggle = document.getElementById('micToggle');
  if (micToggle) micToggle.classList.toggle('off', !micOn);

  const micIcon = document.getElementById('micIcon');
  if (micIcon) micIcon.className = micOn ? 'fas fa-microphone' : 'fas fa-microphone-slash';

  const micLabel = document.getElementById('micLabel');
  if (micLabel) micLabel.textContent = micOn ? 'Mic on' : 'Mic off';

  /* patientlobby: mic visualiser bar */
  const micVisual = document.getElementById('micVisual');
  if (micVisual) {
    micVisual.classList.toggle('silent', !micOn);
    const lbl = micVisual.querySelector('.mic-visual-label');
    if (lbl) lbl.textContent = micOn ? 'Mic active' : 'Mic muted';
  }

  /* therapistlobby: camera-preview overlay controls */
  const micPreviewBtn = document.getElementById('micPreviewBtn');
  if (micPreviewBtn) micPreviewBtn.classList.toggle('off', !micOn);

  const micPreviewIcon = document.getElementById('micPreviewIcon');
  if (micPreviewIcon) micPreviewIcon.className = micOn ? 'fas fa-microphone' : 'fas fa-microphone-slash';

  const audioWave = document.getElementById('audioWave');
  if (audioWave) audioWave.classList.toggle('silent', !micOn);
}



function toggleCam() {
  if (isAudio) return;
  camOn = !camOn;

  
  const camToggle = document.getElementById('camToggle');
  if (camToggle) camToggle.classList.toggle('off', !camOn);

  const camIcon = document.getElementById('camIcon');
  if (camIcon) camIcon.className = camOn ? 'fas fa-video' : 'fas fa-video-slash';

  const camLabel = document.getElementById('camLabel');
  if (camLabel) camLabel.textContent = camOn ? 'Camera on' : 'Camera off';

  
  const camPreviewBtn = document.getElementById('camPreviewBtn');
  if (camPreviewBtn) camPreviewBtn.classList.toggle('off', !camOn);

  const camPreviewIcon = document.getElementById('camPreviewIcon');
  if (camPreviewIcon) camPreviewIcon.className = camOn ? 'fas fa-video' : 'fas fa-video-slash';
}


function initAudioModeUI() {
  if (!isAudio) return;

 
  const camToggle = document.getElementById('camToggle');
  if (camToggle) camToggle.classList.add('off');

  const camIcon = document.getElementById('camIcon');
  if (camIcon) camIcon.className = 'fas fa-video-slash';

  const camLabel = document.getElementById('camLabel');
  if (camLabel) camLabel.textContent = 'Audio only';

  
  const camPreviewBtn = document.getElementById('camPreviewBtn');
  if (camPreviewBtn) camPreviewBtn.classList.add('off');

  const camPreviewIcon = document.getElementById('camPreviewIcon');
  if (camPreviewIcon) camPreviewIcon.className = 'fas fa-video-slash';
}


function saveCallPrefs(role) {
  localStorage.setItem('callPrefs', JSON.stringify({ micOn, camOn, role }));
}
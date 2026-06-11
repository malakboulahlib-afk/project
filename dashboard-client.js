function setText(selector, value) {
  const el = document.querySelector(selector);
  if (el && value !== undefined && value !== null) el.textContent = value;
}

function initials(name) {
  return String(name || '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0].toUpperCase())
    .join('') || 'RA';
}

function formatSessionDate(dateValue) {
  const date = new Date(`${dateValue}T00:00:00`);
  if (Number.isNaN(date.getTime())) return { day: '--', month: '---' };
  return {
    day: String(date.getDate()).padStart(2, '0'),
    month: date.toLocaleDateString('en-US', { month: 'short' }),
  };
}

function formatSessionTime(timeValue) {
  if (!timeValue) return '--:--';
  const [hourText, minuteText] = String(timeValue).split(':');
  const hour = Number(hourText);
  const minute = minuteText || '00';
  const period = hour >= 12 ? 'PM' : 'AM';
  const displayHour = hour % 12 || 12;
  return `${displayHour}:${minute} ${period}`;
}

function greetName(user) {
  const first = user?.first_name || 'there';
  if (user?.role === 'therapist') return `Dr. ${user.last_name || first}`;
  if (user?.role === 'admin') return user.first_name || 'Admin';
  return first;
}

function renderPatientSessions(sessions) {
  const listEl = document.getElementById('upcomingSessionsList');
  const emptyEl = document.getElementById('upcomingSessionsEmpty');
  if (!listEl || !emptyEl) return;

  const upcoming = Array.isArray(sessions)
    ? sessions.filter(session => ['pending', 'confirmed'].includes(session.status))
    : [];

  if (!upcoming.length) {
    listEl.innerHTML = '';
    emptyEl.style.display = 'block';
    return;
  }

  emptyEl.style.display = 'none';
  listEl.innerHTML = upcoming.slice(0, 3).map(session => {
    const { day, month } = formatSessionDate(session.session_date);
    const timeText = formatSessionTime(session.session_time);
    const therapistName = session.therapist_name || 'Therapist';
    const formatLabel = session.format === 'audio' ? 'Audio' : session.format === 'chat' ? 'Chat' : 'Video';
    const actionHref  = session.status === 'confirmed' ? 'patientlobby.html' : '#';
    const actionLabel = session.status === 'confirmed' ? 'Join' : 'Awaiting approval';
    const actionIcon  = session.status === 'confirmed' ? 'fa-video' : 'fa-clock';
    const actionStyle = session.status === 'confirmed' ? '' : 'opacity:0.55;cursor:default;pointer-events:none;';

    return `
      <div class="session-item">
        <div class="session-date-block">
          <div class="day">${day}</div>
          <div class="month">${month}</div>
        </div>
        <div class="session-details">
          <h4>${therapistName}</h4>
          <p>
            <i class="fas fa-clock" style="font-size:0.65rem;"></i>
            ${timeText} · ${session.duration_minutes || 50} min
            &nbsp;<span class="session-type-pill pill-video">${formatLabel}</span>
          </p>
        </div>
        <a href="${actionHref}" class="session-action" style="${actionStyle}">
          <i class="fas ${actionIcon}"></i> ${actionLabel}
        </a>
      </div>`;
  }).join('');
}

function greetWord() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

async function initDashboard() {
  if (!window.RAHAAuth) return;

  try {
    const { user } = await window.RAHAAuth.me();
    const name = `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.email;
    const roleLabel = user.role === 'therapist' ? 'Therapist' : user.role === 'admin' ? 'Admin' : 'Patient';

    if (user.role === 'patient') {
      document.querySelectorAll('.user-avatar').forEach(el => (el.textContent = initials(name)));
      document.querySelectorAll('.user-info h4').forEach(el => (el.textContent = name));
      document.querySelectorAll('.user-info span').forEach(el => (el.textContent = 'Registered member'));
      setText('.topbar-greeting h1', `${greetWord()}, ${greetName(user)} 🌿`);

      try {
        const response = await window.RAHAAuth.request('/api/sessions/me');
        renderPatientSessions(response.sessions || []);
      } catch {
        renderPatientSessions([]);
      }
    } else if (user.role === 'therapist') {
      const displayName = `Dr. ${user.last_name || user.first_name || ''}`.trim();
      document.querySelectorAll('.user-avatar').forEach(el => (el.textContent = initials(name)));
      document.querySelectorAll('.user-info h4').forEach(el => (el.textContent = displayName));
      setText('#greeting', `${greetWord()}, ${greetName(user)} 🌿`);
      setText('#sidebarStatusText', user.profile?.verification_status === 'pending' ? 'Pending review' : 'Available');
    } else if (user.role === 'admin') {
      document.querySelectorAll('.admin-avatar').forEach(el => (el.textContent = initials(name)));
      document.querySelectorAll('.admin-info h4').forEach(el => (el.textContent = name));
      document.querySelectorAll('.admin-info span').forEach(el => (el.textContent = roleLabel));
      setText('.topbar-title h1', `Welcome, ${greetName(user)}`);
      setText('.topbar-title p', 'Platform overview');
    }

    document.querySelectorAll('a[href="login.html"]').forEach(link => {
      link.addEventListener('click', async (event) => {
        event.preventDefault();
        try { await window.RAHAAuth.logout(); } catch {}
        localStorage.removeItem('currentUser');
        localStorage.removeItem('authUser');
        window.location.href = 'login.html';
      });
    });

    document.documentElement.dataset.authRole = user.role;
  } catch {
    window.location.href = 'login.html';
  }
}

document.addEventListener('DOMContentLoaded', initDashboard);
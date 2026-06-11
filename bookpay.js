 /**
 * @returns {boolean}
 */
function isLoggedIn() {
    return !!(
        localStorage.getItem('patientData') ||
        localStorage.getItem('currentUser') ||
        localStorage.getItem('authUser')
    );
}

async function refreshAuthMarker() {
    try {
        const response = await fetch('/api/auth/me', { credentials: 'include' });
        if (!response.ok) {
            localStorage.removeItem('authUser');
            return;
        }
        const data = await response.json();
        if (data?.user) {
            localStorage.setItem('authUser', JSON.stringify(data.user));
        }
    } catch {
        localStorage.removeItem('authUser');
    }
}

document.addEventListener('DOMContentLoaded', refreshAuthMarker);



/**
 * @param {string} t  e.g. "14:30"
 * @returns {string|null}  e.g. "2:30 PM"
 */
function fmtTime(t) {
    if (!t) return null;
    const [h, m] = t.split(':').map(Number);
    return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}



/**
 * @param {string} str  e.g. "2026-03-28"
 * @returns {string|null}
 */
function fmtDate(str) {
    if (!str) return null;
    const d = new Date(str + 'T00:00:00');
    return d.toLocaleDateString('en-GB', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric'
    });
}



const MONTH_NAMES = [
    'January', 'February', 'March', 'April',
    'May', 'June', 'July', 'August',
    'September', 'October', 'November', 'December'
];


const MONTHS_SHORT = [
    'Jan', 'Feb', 'Mar', 'Apr',
    'May', 'Jun', 'Jul', 'Aug',
    'Sep', 'Oct', 'Nov', 'Dec'
];


/**
 * @returns {Object}
 */
function readBooking() {
    try {
        return JSON.parse(localStorage.getItem('currentBooking') || '{}');
    } catch {
        return {};
    }
}

/**
 
 * @returns {Object|null}
 */
function readSelectedTherapist() {
    try {
        return JSON.parse(localStorage.getItem('selectedTherapist') || 'null');
    } catch {
        return null;
    }
}

/**
 * @param {{ status: string, date: string, therapist: string, amount: number }} entry
 */
function saveSessionHistory(entry) {
    try {
        const history = JSON.parse(localStorage.getItem('sessionHistory') || '[]');
        history.push(entry);
        localStorage.setItem('sessionHistory', JSON.stringify(history));
    } catch {
        console.error('bookpay.js: could not write sessionHistory');
    }
}

/**
 * @returns {Array}
 */
function readSessionHistory() {
    try {
        return JSON.parse(localStorage.getItem('sessionHistory') || '[]');
    } catch {
        return [];
    }
}
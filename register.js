
/**
 
 *
 * @param {string} btnId   
 * @param {string} inputId 
 * @param {string} iconId  
 */
function makeToggle(btnId, inputId, iconId) {
    const btn = document.getElementById(btnId);
    if (!btn) return;                          

    btn.addEventListener('click', () => {
        const inp  = document.getElementById(inputId);
        const icon = document.getElementById(iconId);
        const show = inp.type === 'password';
        inp.type       = show ? 'text' : 'password';
        icon.className = show ? 'fas fa-eye-slash' : 'fas fa-eye';
    });
}

/**
 
 *
 * @param {string} id  
 * @param {string} msg 
 *                       
 */
function setErr(id, msg) {
    const input = document.getElementById(id);
    const errEl = document.getElementById('err-' + id);
    if (!input || !errEl) return;

    input.classList.add('error');

    
    if (msg !== undefined) errEl.textContent = msg;

    
    errEl.style.display = 'block';
}

/**
 
 *
 * @param {string} id - the field's id
 */
function clearErr(id) {
    const input = document.getElementById(id);
    const errEl = document.getElementById('err-' + id);
    if (!input || !errEl) return;

    input.classList.remove('error');
    errEl.textContent  = '';         
    errEl.style.display = 'none';    
}

/**
 
 * @param  {string}  email
 * @returns {boolean}
 */
function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/**
 
 *
 * @param {string} btnId   
 * @param {string} message 
 */
function setLoadingBtn(btnId, message) {
    const btn = document.getElementById(btnId);
    if (!btn) return;
    btn.disabled   = true;
    btn.innerHTML  = `<i class="fas fa-spinner fa-spin"></i> ${message}`;
}

/**
 
 *
 * @param {string} url           
 * @param {number} [delay=350]   
 */
function fadeRedirect(url, delay = 350) {
    document.body.style.transition = 'opacity 0.35s ease';
    document.body.style.opacity    = '0';
    setTimeout(() => { window.location.href = url; }, delay);
}

/**
 
  @param {string[]} ids 
 */
function bindClearOnInput(ids) {
    ids.forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('input', () => clearErr(id));
    });
}



document.addEventListener('DOMContentLoaded', () => {


    if (document.getElementById('signupForm')) {
        initSignup();
    }

    if (document.getElementById('loginForm')) {
        initLogin();
    }

});




function initSignup() {

    
    makeToggle('togglePw',  'password',        'pwEyeIcon');
    
    makeToggle('toggleCPw', 'confirmPassword', 'cpwEyeIcon');

    
    bindClearOnInput(['firstName', 'lastName', 'email', 'phone', 'password', 'confirmPassword']);

    
    const pwInput    = document.getElementById('password');
    const pwStrength = document.getElementById('pwStrength');
    const pwLabel    = document.getElementById('pwLabel');
    const bars       = ['bar1', 'bar2', 'bar3'].map(id => document.getElementById(id));

    
    function measureStrength(pw) {
        let score = 0;
        if (pw.length >= 8)  score++;
        if (pw.length >= 12) score++;
        if (/[A-Z]/.test(pw) && /[0-9]/.test(pw)) score++;
        if (/[^A-Za-z0-9]/.test(pw)) score++;

        if (score <= 1) return { level: 1, label: 'Weak',   cls: 'weak'   };
        if (score <= 2) return { level: 2, label: 'Medium', cls: 'medium' };
        return               { level: 3, label: 'Strong', cls: 'strong' };
    }

    pwInput.addEventListener('input', () => {
        const val = pwInput.value;
        if (!val) { pwStrength.style.display = 'none'; return; }

        pwStrength.style.display = 'flex';
        const { level, label, cls } = measureStrength(val);

        bars.forEach((bar, i) => {
            bar.className = 'pw-bar' + (i < level ? ' ' + cls : '');
        });
        pwLabel.textContent = label;
    });

    /* ── Form submission ── */
    document.getElementById('signupForm').addEventListener('submit', async function (e) {
        e.preventDefault();
        let valid = true;

        const firstName       = document.getElementById('firstName').value.trim();
        const lastName        = document.getElementById('lastName').value.trim();
        const email           = document.getElementById('email').value.trim();
        const phone           = document.getElementById('phone').value.trim();
        const password        = document.getElementById('password').value;
        const confirmPassword = document.getElementById('confirmPassword').value;
        const terms           = document.getElementById('terms').checked;
        const role            = document.querySelector('input[name="role"]:checked').value;

        /* Validate each field */
        if (!firstName) { setErr('firstName', 'Please enter your first name'); valid = false; }
        if (!lastName)  { setErr('lastName',  'Please enter your last name');  valid = false; }

        if (!email) {
            setErr('email', 'Please enter your email'); valid = false;
        } else if (!isValidEmail(email)) {
            setErr('email', 'Please enter a valid email address'); valid = false;
        }

        if (!phone) { setErr('phone', 'Please enter your phone number'); valid = false; }

        if (!password) {
            setErr('password', 'Please choose a password'); valid = false;
        } else if (password.length < 8) {
            setErr('password', 'Password must be at least 8 characters'); valid = false;
        }

        if (!confirmPassword) {
            setErr('confirmPassword', 'Please confirm your password'); valid = false;
        } else if (password !== confirmPassword) {
            setErr('confirmPassword', 'Passwords do not match'); valid = false;
        }

        /* Terms checkbox has its own error element (not a field-input) */
        const termsErr = document.getElementById('err-terms');
        if (!terms) {
            termsErr.textContent = 'Please accept the Terms of Service to continue';
            valid = false;
        } else {
            termsErr.textContent = '';
        }

        if (!valid) return;

        /* Show loading state on button */
        setLoadingBtn('submitBtn', 'Creating your account…');

        try {
            const result = await window.RAHAAuth.signup({
                firstName,
                lastName,
                email,
                phone,
                password,
                role,
            });

            localStorage.setItem('currentUser', JSON.stringify(result.user));

            window.location.href = result.nextUrl || 'login.html';
        } catch (error) {
            const banner = document.getElementById('formError');
            const message = document.getElementById('formErrorMsg');
            if (banner && message) {
                message.textContent = error.message || 'Signup failed';
                banner.classList.add('show');
            } else {
                alert(error.message || 'Signup failed');
            }
            const btn = document.getElementById('submitBtn');
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = 'Create account <span class="btn-arrow"><i class="fas fa-arrow-right"></i></span>';
            }
        }
    });
}


/* ══════════════════════════════════════════════
   LOGIN  INITIALISER
   ══════════════════════════════════════════════ */

function initLogin() {

    /* Password visibility toggle (login has only one password field) */
    makeToggle('togglePw', 'password', 'pwIcon');

    /* Clear field errors AND the top error banner as the user types */
    ['email', 'password'].forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('input', () => {
            clearErr(id);
            /* Also hide the form-level error banner (login-specific element) */
            const banner = document.getElementById('formError');
            if (banner) banner.classList.remove('show');
        });
    });

    /* ── Forgot password link ── */
    const forgotLink = document.getElementById('forgotLink');
    if (forgotLink) {
        forgotLink.addEventListener('click', e => {
            e.preventDefault();
            const email = document.getElementById('email').value.trim();
            if (!email) {
                /* Focus the email field so the user knows what to fill in */
                document.getElementById('email').focus();
                return;
            }
            /* Prototype only — no real email is sent */
            alert(`A password reset link would be sent to:\n${email}\n\n(This is a prototype — no email is actually sent.)`);
        });
    }

    /* ── Form submission ── */
    document.getElementById('loginForm').addEventListener('submit', async function (e) {
        e.preventDefault();

        const email    = document.getElementById('email').value.trim();
        const password = document.getElementById('password').value;
        let valid = true;

        /* Validate */
        if (!email || !isValidEmail(email)) {
            setErr('email', 'Please enter a valid email address.');
            valid = false;
        }

        if (!password) {
            setErr('password', 'Please enter your password.');
            valid = false;
        }

        if (!valid) return;

        /* Show loading state */
        setLoadingBtn('submitBtn', 'Signing in…');

        try {
            const result = await window.RAHAAuth.login({ email, password });
            localStorage.setItem('currentUser', JSON.stringify(result.user));

            
            const redirectAfter = localStorage.getItem('redirectAfterLogin');
            if (redirectAfter === 'ourtherapists') {
                fadeRedirect('ourtherapists.html');
            } else {
                fadeRedirect(result.nextUrl || 'patientdashboard.html');
            }
        } catch (error) {
            const banner = document.getElementById('formError');
            const message = document.getElementById('formErrorMsg');
            if (banner && message) {
                message.textContent = error.message || 'Invalid email or password. Please try again.';
                banner.classList.add('show');
            } else {
                alert(error.message || 'Invalid email or password. Please try again.');
            }
            const btn = document.getElementById('submitBtn');
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = 'Sign in <span class="btn-arrow"><i class="fas fa-arrow-right"></i></span>';
            }
        }
    });
}



/**
 
 * @param  {string} email - the email the user typed
 * @returns {string}        destination page filename
 */
function resolveLoginDestination(email) {
    const lowerEmail = email.toLowerCase();

    /* Priority 1: match against data saved during onboarding */
    const checks = [
        { key: 'patientData',   dest: 'patientdashboard.html'   },
        { key: 'therapistData', dest: 'therapistdashboard.html' },
        { key: 'adminData',     dest: 'admindashboard.html'     },
    ];

    for (const { key, dest } of checks) {
        const raw = localStorage.getItem(key);
        if (!raw) continue;

        try {
            const parsed = JSON.parse(raw);
            if (parsed.email && parsed.email.toLowerCase() === lowerEmail) {
                return dest;
            }
        } catch {
            /* Corrupt localStorage entry — skip silently */
        }
    }

    /* Priority 2: email-address heuristics (demo / prototype fallback) */
    if (lowerEmail.includes('dr.') || lowerEmail.includes('@raha.dz')) {
        return 'therapistdashboard.html';
    }
    if (lowerEmail.includes('admin')) {
        return 'admindashboard.html';
    }

    /* Default: patient dashboard */
    return 'patientdashboard.html';
}
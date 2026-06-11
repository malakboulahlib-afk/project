window.RAHAAuth = (() => {
  async function request(url, options = {}) {
    const response = await fetch(url, {
      credentials: 'include',
      headers: options.body instanceof FormData ? undefined : { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options,
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || 'Request failed');
    }
    return data;
  }

  return {
    request,
    signup(payload) {
      return request('/api/auth/signup', { method: 'POST', body: JSON.stringify(payload) });
    },
    login(payload) {
      return request('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) });
    },
    logout() {
      return request('/api/auth/logout', { method: 'POST' });
    },
    me() {
      return request('/api/auth/me');
    },
    savePatientProfile(payload) {
      return request('/api/onboarding/patient', { method: 'POST', body: JSON.stringify(payload) });
    },
    saveTherapistProfile(formData) {
      return request('/api/onboarding/therapist', { method: 'POST', body: formData });
    },
    saveAdminProfile(payload) {
      return request('/api/onboarding/admin', { method: 'POST', body: JSON.stringify(payload) });
    },
  };
})();
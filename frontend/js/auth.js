let mode = 'login';
const msg = document.getElementById('msg');

// switch between login and sign up
function setMode(newMode) {
  mode = newMode;
  msg.textContent = '';

  if (mode === 'login') {
    document.getElementById('register-fields').hidden = true;
    document.getElementById('tab-login').className = 'active';
    document.getElementById('tab-register').className = '';
    document.getElementById('submit').textContent = 'Login';
  } else {
    document.getElementById('register-fields').hidden = false;
    document.getElementById('tab-login').className = '';
    document.getElementById('tab-register').className = 'active';
    document.getElementById('submit').textContent = 'Sign up';
  }
}

document.getElementById('tab-login').onclick = function () {
  setMode('login');
};
document.getElementById('tab-register').onclick = function () {
  setMode('register');
};

// when the main button is clicked
document.getElementById('submit').onclick = async function () {
  const data = {
    email: document.getElementById('email').value.trim(),
    password: document.getElementById('password').value
  };

  let url = '/login';

  if (mode === 'register') {
    url = '/register';
    data.name = document.getElementById('name').value.trim();
    data.block = document.getElementById('block').value.trim();
    data.room = document.getElementById('room').value.trim();
  }

  try {
    const result = await api(url, 'POST', data);

    // save login details in the browser
    localStorage.setItem('token', result.token);
    localStorage.setItem('user', JSON.stringify(result.user));

    // warden goes to admin page, students to student page
    if (result.user.role === 'admin') {
      window.location.href = 'admin.html';
    } else {
      window.location.href = 'student.html';
    }
  } catch (error) {
    showMessage(msg, error.message, 'err');
  }
};

// already logged in? skip the login page
const savedUser = getUser();
if (savedUser && getToken()) {
  if (savedUser.role === 'admin') {
    window.location.href = 'admin.html';
  } else {
    window.location.href = 'student.html';
  }
}
// ===== FORGOT PASSWORD (EMAIL OTP) =====
const authMain = document.getElementById('auth-main');
const forgotSection = document.getElementById('forgot-section');
const forgotLink = document.getElementById('forgot-link');
const backToLogin = document.getElementById('back-to-login');
const sendOtpBtn = document.getElementById('send-otp-btn');
const otpFields = document.getElementById('otp-fields');
const resetSubmitBtn = document.getElementById('reset-submit-btn');
const msgEl = document.getElementById('msg');

forgotLink.addEventListener('click', function (e) {
  e.preventDefault();
  authMain.hidden = true;
  forgotSection.hidden = false;
  otpFields.hidden = true;
  msgEl.textContent = '';
});

backToLogin.addEventListener('click', function (e) {
  e.preventDefault();
  forgotSection.hidden = true;
  authMain.hidden = false;
  msgEl.textContent = '';
});

sendOtpBtn.addEventListener('click', async function () {
  const email = document.getElementById('reset-email').value.trim();
  msgEl.textContent = 'Sending OTP...';

  try {
    const res = await fetch('/api/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email })
    });
    const data = await res.json();
    if (!res.ok) {
      msgEl.textContent = data.error || 'Could not send OTP';
      return;
    }
    msgEl.textContent = data.message;
    otpFields.hidden = false;
  } catch (err) {
    msgEl.textContent = 'Network error. Please try again.';
  }
});

resetSubmitBtn.addEventListener('click', async function () {
  const email = document.getElementById('reset-email').value.trim();
  const otp = document.getElementById('reset-otp').value.trim();
  const newPassword = document.getElementById('reset-new-password').value;
  msgEl.textContent = 'Updating password...';

  try {
    const res = await fetch('/api/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, otp, newPassword })
    });
    const data = await res.json();
    if (!res.ok) {
      msgEl.textContent = data.error || 'Could not reset password';
      return;
    }
    msgEl.textContent = data.message;
    setTimeout(function () {
      forgotSection.hidden = true;
      authMain.hidden = false;
    }, 1500);
  } catch (err) {
    msgEl.textContent = 'Network error. Please try again.';
  }
});
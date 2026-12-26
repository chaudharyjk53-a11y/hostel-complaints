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

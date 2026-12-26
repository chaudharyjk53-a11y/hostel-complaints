// functions used by all pages

function getToken() {
  return localStorage.getItem('token');
}

function getUser() {
  const u = localStorage.getItem('user');
  if (u) {
    return JSON.parse(u);
  }
  return null;
}

// send a request to the backend
async function api(url, method, body) {
  const options = {
    method: method || 'GET',
    headers: { 'Content-Type': 'application/json' }
  };

  // send the login token if we have one
  if (getToken()) {
    options.headers['Authorization'] = 'Bearer ' + getToken();
  }
  if (body) {
    options.body = JSON.stringify(body);
  }

  const res = await fetch('/api' + url, options);

  let data = {};
  try {
    data = await res.json();
  } catch (e) {
    // backend did not send json
  }

  // token expired or not logged in
  if (res.status === 401) {
    logout();
  }
  if (!res.ok) {
    throw new Error(data.error || 'Server error. Is the backend running?');
  }
  return data;
}

function logout() {
  localStorage.clear();
  window.location.href = 'index.html';
}

// if the wrong person opens a page, send them to login
function checkRole(role) {
  const user = getUser();
  if (!user || user.role !== role) {
    window.location.href = 'index.html';
    return null;
  }
  return user;
}

// shows red (err) or green (ok) message
function showMessage(element, text, type) {
  element.textContent = text;
  element.className = 'msg ' + type;
}

// stops users from putting html/scripts in their complaint
function safeText(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function formatDate(date) {
  return new Date(date).toLocaleString();
}

// css class for the coloured stripe on the card
function statusClass(status) {
  if (status === 'In Progress') return 's-progress';
  if (status === 'Resolved') return 's-resolved';
  return '';
}

// show or hide the photo of a complaint (used by student and warden pages)
async function togglePhoto(id, button) {
  const box = document.getElementById('photo' + id);
  if (box.innerHTML !== '') {
    box.innerHTML = '';
    button.textContent = 'View photo';
    return;
  }
  button.textContent = 'Loading...';
  try {
    const data = await api('/complaints/' + id + '/photo');
    box.innerHTML = '<img src="' + data.photo + '" alt="Photo of the problem">';
    button.textContent = 'Hide photo';
  } catch (error) {
    button.textContent = 'View photo';
    alert(error.message);
  }
}

// make the website installable as an app (PWA)
if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('sw.js');
  });
}

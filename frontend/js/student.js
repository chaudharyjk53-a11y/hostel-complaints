const user = checkRole('student');
const msg = document.getElementById('msg');
const list = document.getElementById('list');
let photoData = '';   // the small version of the chosen photo, as text

if (user) {
  document.getElementById('hello').textContent =
    user.name + ' - Block ' + user.block + ', Room ' + user.room;
}

// notices from the warden
async function loadAnnouncements() {
  try {
    const notes = await api('/announcements');
    const box = document.getElementById('announceBox');

    if (notes.length === 0) {
      box.hidden = true;
      return;
    }

    let html = '';
    for (let i = 0; i < notes.length; i++) {
      const n = notes[i];
      let cls = 'ann';
      let tag = '';
      if (n.important) {
        cls += ' important';
        tag = ' <span class="badge High">Important</span>';
      }
      html += '<div class="' + cls + '">' +
        '<strong>' + safeText(n.title) + '</strong>' + tag +
        '<p>' + safeText(n.body) + '</p>' +
        '<p class="meta">' + formatDate(n.createdAt) + '</p>' +
      '</div>';
    }
    document.getElementById('announceList').innerHTML = html;
    box.hidden = false;
  } catch (error) {
    // notices are extra, so ignore any error here
  }
}

// get my complaints from backend and show them
async function loadComplaints() {
  const complaints = await api('/complaints');

  if (complaints.length === 0) {
    list.innerHTML = '<p class="empty">No complaints yet. Add one using the form.</p>';
    return;
  }

  let html = '';
  for (let i = 0; i < complaints.length; i++) {
    html += makeCard(complaints[i]);
  }
  list.innerHTML = html;
}

// html for one complaint card
function makeCard(c) {
  let ratingPart = '';

  // rating is only for resolved complaints
  if (c.status === 'Resolved') {
    if (c.rating) {
      ratingPart = '<p class="meta">You rated this ' + c.rating + '/5</p>';
    } else {
      ratingPart =
        '<div class="admin-actions" style="grid-template-columns: 1fr auto;">' +
          '<select id="rate' + c.id + '">' +
            '<option value="5">5 - Very good</option>' +
            '<option value="4">4</option>' +
            '<option value="3">3</option>' +
            '<option value="2">2</option>' +
            '<option value="1">1 - Poor</option>' +
          '</select>' +
          '<button onclick="rateComplaint(' + c.id + ')">Rate</button>' +
        '</div>';
    }
  }

  let remarkPart = '';
  if (c.remark) {
    remarkPart = '<div class="remark"><b>Warden:</b> ' + safeText(c.remark) + '</div>';
  }

  // who is working on it
  let assignedPart = '';
  if (c.assignedName) {
    assignedPart = '<p class="assigned">Assigned to <b>' + safeText(c.assignedName) + '</b> (' +
      safeText(c.assignedPost) + ') <a href="tel:+91' + safeText(c.assignedPhone) + '">Call</a></p>';
  }

  let photoPart = '';
  if (c.hasPhoto) {
    photoPart = '<button class="photo-btn" onclick="togglePhoto(' + c.id + ', this)">View photo</button>' +
      '<div id="photo' + c.id + '" class="photo-view"></div>';
  }

  let resolvedPart = '';
  if (c.resolvedAt) {
    resolvedPart = ', resolved on ' + formatDate(c.resolvedAt);
  }

  return '<div class="slip ' + statusClass(c.status) + '">' +
    '<div class="slip-head">' +
      '<strong>' + safeText(c.category) + '</strong>' +
      '<span>' +
        '<span class="badge ' + c.priority + '">' + c.priority + '</span> ' +
        '<span class="badge">' + c.status + '</span>' +
      '</span>' +
    '</div>' +
    '<p>' + safeText(c.description) + '</p>' +
    '<p class="meta">Filed on ' + formatDate(c.createdAt) + resolvedPart + '</p>' +
    photoPart +
    assignedPart +
    remarkPart +
    ratingPart +
  '</div>';
}

// makes the photo smaller (max 1000px, jpeg) so it uploads fast
function compressPhoto(file) {
  return new Promise(function (resolve, reject) {
    const reader = new FileReader();
    reader.onload = function () {
      const img = new Image();
      img.onload = function () {
        const max = 1000;
        let width = img.width;
        let height = img.height;
        if (width > max || height > max) {
          const scale = max / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.7));
      };
      img.onerror = function () {
        reject(new Error('This file is not a picture'));
      };
      img.src = reader.result;
    };
    reader.onerror = function () {
      reject(new Error('Could not read the photo'));
    };
    reader.readAsDataURL(file);
  });
}

// when a photo is chosen
document.getElementById('photo').onchange = async function () {
  const file = this.files[0];
  const preview = document.getElementById('preview');
  photoData = '';
  preview.hidden = true;
  if (!file) return;

  try {
    photoData = await compressPhoto(file);
    preview.src = photoData;
    preview.hidden = false;
  } catch (error) {
    showMessage(msg, error.message, 'err');
    this.value = '';
  }
};

// submit button
document.getElementById('send').onclick = async function () {
  const description = document.getElementById('description').value;
  const category = document.getElementById('category').value;

  const data = { description: description };
  // empty category means auto detect, so we don't send it
  if (category !== '') {
    data.category = category;
  }
  if (photoData !== '') {
    data.photo = photoData;
  }

  try {
    await api('/complaints', 'POST', data);
    document.getElementById('description').value = '';
    document.getElementById('photo').value = '';
    document.getElementById('preview').hidden = true;
    photoData = '';
    showMessage(msg, 'Complaint submitted', 'ok');
    loadComplaints();
  } catch (error) {
    showMessage(msg, error.message, 'err');
  }
};

// rating
async function rateComplaint(id) {
  const rating = document.getElementById('rate' + id).value;
  try {
    await api('/complaints/' + id + '/feedback', 'POST', { rating: rating });
    loadComplaints();
  } catch (error) {
    alert(error.message);
  }
}

loadAnnouncements();
loadComplaints();

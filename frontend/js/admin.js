checkRole('admin');

let allComplaints = [];
let catChart = null;
let statusChart = null;
let staffList = [];

// which staff member usually fixes which kind of problem
const SUGGESTED = {
  'Water': 'Plumber',
  'Electricity': 'Electrician',
  'Maintenance': 'Carpenter',
  'Mess Food': 'Supervisor',
  'Cleanliness': 'Supervisor',
  'WiFi': 'Supervisor',
  'Other': 'Supervisor'
};

// number boxes and charts
async function loadStats() {
  const s = await api('/stats');

  document.getElementById('stats').innerHTML =
    '<div class="stat"><b>' + s.total + '</b>Total</div>' +
    '<div class="stat"><b>' + s.byStatus['Pending'] + '</b>Pending</div>' +
    '<div class="stat"><b>' + s.byStatus['In Progress'] + '</b>In progress</div>' +
    '<div class="stat"><b>' + s.byStatus['Resolved'] + '</b>Resolved</div>' +
    '<div class="stat"><b>' + s.overdue + '</b>Overdue (48h+)</div>' +
    '<div class="stat"><b>' + s.avgResolutionHours + '</b>Avg fix time (hrs)</div>';

  countUp();

  // delete old charts first, else chart.js gives an error on refresh
  if (catChart) catChart.destroy();
  if (statusChart) statusChart.destroy();

  catChart = new Chart(document.getElementById('catChart'), {
    type: 'bar',
    data: {
      labels: Object.keys(s.byCategory),
      datasets: [{
        data: Object.values(s.byCategory),
        backgroundColor: '#1f5f5b'
      }]
    },
    options: {
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: { y: { beginAtZero: true, ticks: { precision: 0 } } }
    }
  });

  statusChart = new Chart(document.getElementById('statusChart'), {
    type: 'doughnut',
    data: {
      labels: Object.keys(s.byStatus),
      datasets: [{
        data: Object.values(s.byStatus),
        backgroundColor: ['orange', '#2a62b3', 'green']
      }]
    },
    options: { maintainAspectRatio: false }
  });
}

// get all complaints
async function loadComplaints() {
  allComplaints = await api('/complaints');
  showComplaints();
}

// show complaints after applying search and filters
function showComplaints() {
  const search = document.getElementById('q').value.toLowerCase();
  const status = document.getElementById('fStatus').value;
  const category = document.getElementById('fCat').value;

  let html = '';
  let count = 0;

  for (let i = 0; i < allComplaints.length; i++) {
    const c = allComplaints[i];

    if (status !== '' && c.status !== status) continue;
    if (category !== '' && c.category !== category) continue;

    const text = (c.description + ' ' + c.studentName + ' ' + c.block + ' ' + c.room).toLowerCase();
    if (search !== '' && text.indexOf(search) === -1) continue;

    html += makeCard(c);
    count++;
  }

  if (count === 0) {
    html = '<p class="empty">No complaints found.</p>';
  }
  document.getElementById('list').innerHTML = html;
}

// html for one complaint card
function makeCard(c) {
  let options = '';
  const statuses = ['Pending', 'In Progress', 'Resolved'];
  for (let i = 0; i < statuses.length; i++) {
    let selected = '';
    if (statuses[i] === c.status) selected = 'selected';
    options += '<option ' + selected + '>' + statuses[i] + '</option>';
  }

  let rating = '';
  if (c.rating) {
    rating = ' <span class="badge">Rated ' + c.rating + '/5</span>';
  }

  // list of staff to assign this complaint to
  let staffOptions = '<option value="">Not assigned</option>';
  for (let j = 0; j < staffList.length; j++) {
    const s = staffList[j];
    let chosen = '';
    if (c.assignedTo === s.id) chosen = 'selected';
    staffOptions += '<option value="' + s.id + '" ' + chosen + '>' + safeText(s.name) + ' (' + safeText(s.post) + ')</option>';
  }

  let photoPart = '';
  if (c.hasPhoto) {
    photoPart = '<button class="photo-btn" onclick="togglePhoto(' + c.id + ', this)">View photo</button>' +
      '<div id="photo' + c.id + '" class="photo-view"></div>';
  }

  return '<div class="slip ' + statusClass(c.status) + '">' +
    '<div class="slip-head">' +
      '<strong>' + safeText(c.category) + ' - Block ' + safeText(c.block) + ', Room ' + safeText(c.room) + '</strong>' +
      '<span><span class="badge ' + c.priority + '">' + c.priority + '</span>' + rating + '</span>' +
    '</div>' +
    '<p>' + safeText(c.description) + '</p>' +
    '<p class="meta">' + safeText(c.studentName) + ' filed on ' + formatDate(c.createdAt) + '</p>' +
    photoPart +
    '<div class="assign-row">' +
      '<select id="assign' + c.id + '">' + staffOptions + '</select>' +
      '<span class="hint">Suggested: ' + (SUGGESTED[c.category] || 'Supervisor') + '</span>' +
    '</div>' +
    '<div class="admin-actions">' +
      '<select id="status' + c.id + '">' + options + '</select>' +
      '<input id="remark' + c.id + '" value="' + safeText(c.remark).replace(/"/g, '&quot;') + '" placeholder="Remark for student">' +
      '<button onclick="updateComplaint(' + c.id + ')">Save</button>' +
    '</div>' +
  '</div>';
}

// save status and remark
async function updateComplaint(id) {
  const status = document.getElementById('status' + id).value;
  const remark = document.getElementById('remark' + id).value;

  const data = { status: status, remark: remark };
  // only send the staff choice if the staff list was loaded
  if (staffList.length > 0) {
    data.assignedTo = document.getElementById('assign' + id).value;
  }

  try {
    await api('/complaints/' + id, 'PATCH', data);
    loadComplaints();
    loadStats();
  } catch (error) {
    alert(error.message);
  }
}

// weekly summary button
document.getElementById('sumBtn').onclick = async function () {
  const summary = document.getElementById('summary');
  summary.textContent = 'Please wait...';
  try {
    const data = await api('/summary');
    summary.textContent = data.summary;
  } catch (error) {
    summary.textContent = error.message;
  }
};

// run the filter when user types or changes a dropdown
document.getElementById('q').oninput = showComplaints;
document.getElementById('fStatus').onchange = showComplaints;
document.getElementById('fCat').onchange = showComplaints;

// numbers count up from 0
function countUp() {
  if (!window.requestAnimationFrame) return;
  const boxes = document.querySelectorAll('#stats .stat b');
  boxes.forEach(function (b) {
    const target = parseFloat(b.textContent);
    const decimals = b.textContent.indexOf('.') !== -1 ? 1 : 0;
    const start = performance.now();
    function step(now) {
      const t = Math.min((now - start) / 900, 1);
      b.textContent = (target * t).toFixed(decimals);
      if (t < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  });
}

// staff list for the "assign to" boxes
async function loadStaff() {
  try {
    staffList = await api('/staff');
  } catch (error) {
    staffList = [];
  }
}

// announcements
async function loadAnnouncements() {
  const notes = await api('/announcements');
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
      '<button class="del" onclick="deleteAnnouncement(' + n.id + ')">Delete</button>' +
      '<strong>' + safeText(n.title) + '</strong>' + tag +
      '<p>' + safeText(n.body) + '</p>' +
      '<p class="meta">' + formatDate(n.createdAt) + '</p>' +
    '</div>';
  }
  document.getElementById('annList').innerHTML = html;
}

document.getElementById('annBtn').onclick = async function () {
  const msg = document.getElementById('annMsg');
  try {
    await api('/announcements', 'POST', {
      title: document.getElementById('annTitle').value,
      body: document.getElementById('annBody').value,
      important: document.getElementById('annImportant').checked
    });
    document.getElementById('annTitle').value = '';
    document.getElementById('annBody').value = '';
    document.getElementById('annImportant').checked = false;
    showMessage(msg, 'Announcement posted', 'ok');
    loadAnnouncements();
  } catch (error) {
    showMessage(msg, error.message, 'err');
  }
};

async function deleteAnnouncement(id) {
  if (!confirm('Delete this announcement?')) return;
  try {
    await api('/announcements/' + id, 'DELETE');
    loadAnnouncements();
  } catch (error) {
    alert(error.message);
  }
}

loadStats();
loadAnnouncements();
loadStaff().then(loadComplaints);

// all staff from the hostel duty chart
const staff = [
  { name: 'Ajay Mishra', post: 'Supervisor', type: 'supervisor', note: 'Looks after electrician, carpenter, plumber, RO and generator work.', shift: '', phone: '8738974514' },
  { name: 'Ramesh Kumar', post: 'Electrician', type: 'electrician', note: '', shift: '11:00 PM - 7:30 PM', phone: '9721904075' },
  { name: 'Pankaj Baudh', post: 'Electrician', type: 'electrician', note: '', shift: '09:00 AM - 5:30 PM', phone: '8303193418' },
  { name: 'Balram', post: 'Electrician', type: 'electrician', note: '', shift: '8:00 PM - 6:00 AM', phone: '6392005500' },
  { name: 'Shubham Kumar', post: 'Carpenter', type: 'carpenter', note: '', shift: '', phone: '9140119267' },
  { name: 'Vinod Maurya', post: 'Plumber', type: 'plumber', note: '', shift: '', phone: '9506799206' },
  { name: 'Mohd. Saajid', post: 'Plumber', type: 'plumber', note: '', shift: '', phone: '9616954311' },
  { name: 'Ram Kumar Yadav', post: 'RO Operator', type: 'ro', note: '', shift: '', phone: '9598990836' },
  { name: 'Rajesh Pandey', post: 'Generator Operator', type: 'generator', note: '', shift: '', phone: '7607213994' },
  { name: 'Sudhir Gaud', post: 'Ambulance Driver', type: 'ambulance', note: '', shift: '06:00 PM - 06:00 AM', phone: '9795414438' },
  { name: 'Mohd. Nasim', post: 'Ambulance Driver', type: 'ambulance', note: '', shift: '10:00 AM - 05:00 PM', phone: '9519815422' },
  { name: 'Amit Kumar Sharma', post: 'Compounder (Health Centre)', type: 'health', note: '', shift: '', phone: '9170488664' },
  { name: 'Vijay Singh Yadav', post: 'Medical Attendant (Health Centre)', type: 'health', note: '', shift: '', phone: '9305434738' },
  { name: 'Janmejaya Singh', post: 'Compounder (Health Centre)', type: 'health', note: '', shift: '', phone: '6391195716' }
];

// buttons for filtering
const filters = [
  { key: 'all', label: 'All' },
  { key: 'supervisor', label: 'Supervisor' },
  { key: 'electrician', label: 'Electrician' },
  { key: 'carpenter', label: 'Carpenter' },
  { key: 'plumber', label: 'Plumber' },
  { key: 'ro', label: 'RO Operator' },
  { key: 'generator', label: 'Generator' },
  { key: 'ambulance', label: 'Ambulance' },
  { key: 'health', label: 'Health Centre' }
];

let currentFilter = 'all';

// back button goes to the right page
const user = getUser();
const backLink = document.getElementById('backLink');
if (user && user.role === 'student') {
  backLink.href = 'student.html';
  backLink.textContent = 'Back to dashboard';
} else if (user && user.role === 'admin') {
  backLink.href = 'admin.html';
  backLink.textContent = 'Back to dashboard';
} else {
  backLink.href = 'index.html';
  backLink.textContent = 'Back to login';
}

// first letters of the name, for the round picture
function initials(name) {
  const words = name.split(' ');
  let letters = words[0][0];
  if (words.length > 1) {
    letters += words[1][0];
  }
  return letters.toUpperCase();
}

// 8738974514 -> 87389 74514
function showPhone(phone) {
  return phone.slice(0, 5) + ' ' + phone.slice(5);
}

// emergency box at the top
function showEmergency() {
  let html = '';
  for (let i = 0; i < staff.length; i++) {
    const s = staff[i];
    if (s.type === 'ambulance' || s.type === 'health') {
      let time = '';
      if (s.shift) {
        time = ' | ' + s.shift;
      }
      html += '<div class="em-item">' +
        '<div><b>' + s.name + '</b><small>' + s.post + time + '</small></div>' +
        '<a class="call red" href="tel:+91' + s.phone + '">Call</a>' +
      '</div>';
    }
  }
  document.getElementById('emergencyList').innerHTML = html;
}

// filter buttons
function showChips() {
  let html = '';
  for (let i = 0; i < filters.length; i++) {
    let cls = '';
    if (filters[i].key === currentFilter) {
      cls = 'active';
    }
    html += '<button class="' + cls + '" onclick="setFilter(\'' + filters[i].key + '\')">' + filters[i].label + '</button>';
  }
  document.getElementById('chips').innerHTML = html;
}

function setFilter(key) {
  currentFilter = key;
  showChips();
  showStaff();
}

// used by the "Who should I call?" buttons
function guideClick(key) {
  document.getElementById('search').value = '';
  setFilter(key);
  document.getElementById('search').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// html for one staff card
function makeCard(s) {
  let note = '';
  if (s.note) {
    note = '<p class="staff-info">' + s.note + '</p>';
  }
  let shift = '';
  if (s.shift) {
    shift = '<p class="staff-info">Duty time: <b>' + s.shift + '</b></p>';
  }

  return '<div class="staff-card ' + s.type + '">' +
    '<div class="staff-top">' +
      '<div class="avatar">' + initials(s.name) + '</div>' +
      '<div><div class="staff-name">' + s.name + '</div><div class="staff-post">' + s.post + '</div></div>' +
    '</div>' +
    note +
    shift +
    '<a class="call" href="tel:+91' + s.phone + '">Call ' + showPhone(s.phone) + '</a>' +
  '</div>';
}

// show staff after search and filter
function showStaff() {
  const search = document.getElementById('search').value.toLowerCase();
  let html = '';
  let count = 0;

  for (let i = 0; i < staff.length; i++) {
    const s = staff[i];
    if (currentFilter !== 'all' && s.type !== currentFilter) continue;
    if (search !== '' && (s.name + ' ' + s.post).toLowerCase().indexOf(search) === -1) continue;
    html += makeCard(s);
    count++;
  }

  if (count === 0) {
    html = '<p class="empty" style="grid-column: 1 / -1;">No one found. Try another name or filter.</p>';
  }
  document.getElementById('staffList').innerHTML = html;
  document.getElementById('count').textContent = count + ' of ' + staff.length + ' people shown';
}

document.getElementById('search').oninput = showStaff;

showEmergency();
showChips();
showStaff();

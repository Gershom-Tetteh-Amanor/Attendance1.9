/* ═══════════════════════════════════════════════
   CONFIG — single source of truth
   Edit FIREBASE block with your Firebase project values.
═══════════════════════════════════════════════ */
'use strict';

const CONFIG = Object.freeze({

  /* ── Firebase (replace ALL values) ── */
  FIREBASE: {
    apiKey:            'YOUR_API_KEY',
    authDomain:        'YOUR_PROJECT.firebaseapp.com',
    databaseURL:       'https://YOUR_PROJECT-default-rtdb.firebaseio.com',
    projectId:         'YOUR_PROJECT',
    storageBucket:     'YOUR_PROJECT.appspot.com',
    messagingSenderId: 'YOUR_SENDER_ID',
    appId:             'YOUR_APP_ID',
  },

  /* ── GitHub Pages site URL (used in TA invite links) ── */
  SITE_URL: (() => {
    const { origin, pathname } = window.location;
    return origin + pathname.replace(/\/[^/]*$/, '/');
  })(),

  /* ── localStorage keys ── */
  KEYS: Object.freeze({
    USER:    'ug_qr_user',
    TOKEN:   'ug_qr_token',
    THEME:   'ug_qr_theme',
  }),

  /* ── UG email rules ── */
  LECTURER_EMAIL_SUFFIX: '.ug.edu.gh',
  TA_EMAIL_SUFFIX:       '@st.ug.edu.gh',

  /* ── All UG departments (sorted alphabetically) ── */
  DEPARTMENTS: [
    'Accounting',
    'African Studies',
    'Agricultural Economics & Agribusiness',
    'Agricultural Engineering',
    'Animal Science',
    'Anatomy & Cell Biology',
    'Arts & Social Sciences Education',
    'Banking & Finance',
    'Basic Education',
    'Biochemistry, Cell & Molecular Biology',
    'Biomedical Engineering',
    'Business Administration',
    'Chemistry',
    'Child Health',
    'Civil Engineering',
    'Classics',
    'Communication Studies',
    'Community Health',
    'Computer Engineering',
    'Computer Science',
    'Crop Science',
    'Curriculum & Teaching',
    'Dance Studies',
    'Earth Science',
    'Economics',
    'Educational Foundations',
    'Electrical & Electronic Engineering',
    'English',
    'Epidemiology',
    'Food Science & Nutrition',
    'French',
    'General Studies',
    'Geography & Resource Development',
    'History',
    'Human Resource Management',
    'Immunology',
    'Information Studies',
    'Interdisciplinary Studies',
    'Law',
    'Linguistics',
    'Management Information Systems',
    'Marketing & Entrepreneurship',
    'Mathematics',
    'Mechanical Engineering',
    'Medical Biochemistry',
    'Medical Laboratory Sciences',
    'Medical Pharmacology',
    'Music',
    'Nursing',
    'Obstetrics & Gynaecology',
    'Operations & Management Information Systems',
    'Optometry',
    'Parasitology',
    'Pathology',
    'Pharmacy Practice',
    'Pharmacognosy & Herbal Medicine',
    'Philosophy & Classics',
    'Physical Education & Sport Sciences',
    'Physics',
    'Physiology',
    'Plant & Environmental Biology',
    'Political Science',
    'Psychology',
    'Public Administration',
    'Radiology',
    'Religious Studies',
    'Russian',
    'Science & Mathematics Education',
    'Sociology',
    'Soil Science',
    'Social, Statistical & Economic Research',
    'Statistics & Actuarial Science',
    'Surgery',
    'Teacher Education',
    'Theatre Arts',
    'Virology',
    'Zoology',
  ],
});

/* ── Initialise Firebase ── */
(function initFirebase() {
  if (CONFIG.FIREBASE.apiKey.startsWith('YOUR_')) return;
  try {
    if (!firebase.apps?.length) firebase.initializeApp(CONFIG.FIREBASE);
    CONFIG._db = firebase.database();          // realtime listener for live check-ins
    console.log('✅ Firebase connected');
  } catch (e) {
    console.warn('Firebase init skipped:', e.message);
  }
})();

// ==============================================================================
// Study Circle — Official Academic Offerings & CBSE Curriculum Structure
// ==============================================================================
// 1. 9th & 10th standard: Maths, Science, English, SS, and Hindi
// 2. 11th & 12th Commerce: Accountancy, Business Studies, Economics, English, Entrepreneurship, Information Practices
// 3. 11th & 12th Science: Maths, Biology, Physics, Chemistry
// ==============================================================================

export const ACADEMIC_OFFERINGS = {
  secondary: {
    id: 'secondary',
    title: 'Class 9th & 10th (Secondary)',
    shortTitle: '9th & 10th Foundation & Boards',
    classes: ['9', '10'],
    subjects: [
      'Mathematics',
      'Science',
      'English',
      'Social Science (SS)',
      'Hindi',
    ],
    badgeColor: '#2563eb',
    badgeBg: '#eff6ff',
  },
  commerce: {
    id: 'commerce',
    title: 'Class 11th & 12th Commerce',
    shortTitle: '11th & 12th Commerce Stream',
    classes: ['11', '12'],
    subjects: [
      'Accountancy',
      'Business Studies',
      'Economics',
      'English',
      'Entrepreneurship',
      'Information Practices',
    ],
    badgeColor: '#d97706',
    badgeBg: '#fffbeb',
  },
  science: {
    id: 'science',
    title: 'Class 11th & 12th Science',
    shortTitle: '11th & 12th Science Stream',
    classes: ['11', '12'],
    subjects: [
      'Physics',
      'Chemistry',
      'Mathematics',
      'Biology',
    ],
    badgeColor: '#10b981',
    badgeBg: '#ecfdf5',
  },
}

export const TARGET_STREAM_PRESETS = [
  'CBSE Class 9th Foundation (Maths, Science, English, SS, Hindi)',
  'CBSE Class 10th Board Master (Maths, Science, English, SS, Hindi)',
  'Class 11th Science (Physics, Chemistry, Maths, Biology)',
  'Class 12th Science Board & Competitive (Physics, Chemistry, Maths, Biology)',
  'Class 11th Commerce (Accounts, BST, Economics, English, Entrepreneurship, IP)',
  'Class 12th Commerce Board Toppers (Accounts, BST, Economics, English, Entrepreneurship, IP)',
]

export function getSubjectsForClass(classLevel) {
  if (classLevel === '9' || classLevel === '10') {
    return ACADEMIC_OFFERINGS.secondary.subjects
  }
  if (classLevel === '11' || classLevel === '12') {
    return [
      ...ACADEMIC_OFFERINGS.science.subjects,
      ...ACADEMIC_OFFERINGS.commerce.subjects,
    ].filter((v, i, a) => a.indexOf(v) === i)
  }
  // Return all unique subjects
  return [
    ...ACADEMIC_OFFERINGS.secondary.subjects,
    ...ACADEMIC_OFFERINGS.science.subjects,
    ...ACADEMIC_OFFERINGS.commerce.subjects,
  ].filter((v, i, a) => a.indexOf(v) === i)
}

export function getAllSubjectsList() {
  return [
    'Mathematics',
    'Science',
    'English',
    'Social Science (SS)',
    'Hindi',
    'Physics',
    'Chemistry',
    'Biology',
    'Accountancy',
    'Business Studies',
    'Economics',
    'Entrepreneurship',
    'Information Practices',
    'Science & Mathematics', // Historical combo
  ]
}

export const OFFICIAL_FACULTIES = [
  { id: 1, name: 'Sahil Sir', subjects: 'Accountancy', stream: 'Commerce', qualification: 'M.Com, CA-Inter, CBSE Board Accountancy Specialist' },
  { id: 2, name: 'Lakshya Sir', subjects: 'Economics', stream: 'Commerce', qualification: 'M.A. Economics, CBSE Senior Faculty' },
  { id: 3, name: 'Ansh Sir', subjects: 'Business Studies', stream: 'Commerce', qualification: 'M.Com, MBA (Finance), Case Study & Management Specialist' },
  { id: 4, name: 'Girish Sir', subjects: 'Entrepreneurship', stream: 'Commerce', qualification: 'M.Com, Entrepreneurship Specialist' },
  { id: 5, name: 'Nisarg Sir', subjects: 'Economics', stream: 'Commerce', qualification: 'M.A. Economics, Micro & Macro Economics Mentor' },
  { id: 6, name: "Saanch Ma'am", subjects: 'Accountancy', stream: 'Commerce', qualification: 'M.Com, Accountancy Faculty' },
  { id: 7, name: 'Yogesh Sir', subjects: 'Biology & Chemistry', stream: 'Science', qualification: 'M.Sc. Life Sciences, NEET & CBSE Faculty' },
  { id: 8, name: 'Mukesh Sir', subjects: 'Physics', stream: 'Science', qualification: 'M.Sc. Physics, Numerical Problem Expert' },
  { id: 9, name: 'Nikhil Sir', subjects: 'Mathematics & Science', stream: 'Secondary & Science', qualification: 'M.Sc. Mathematics, Foundation Expert' },
  { id: 10, name: 'Jinesh Sir', subjects: 'Mathematics', stream: 'Secondary & Science', qualification: 'M.Sc. Mathematics, Senior Board Expert' },
  { id: 11, name: "Sweta Ma'am", subjects: 'English', stream: 'All Streams', qualification: 'M.A. English Literature, B.Ed.' },
  { id: 12, name: "Swarlin Ma'am", subjects: 'Social Science (SS)', stream: 'Secondary (9th & 10th)', qualification: 'M.A. History & Political Science, B.Ed.' },
  { id: 13, name: "Seema Ma'am", subjects: 'Hindi', stream: 'Secondary (9th & 10th)', qualification: 'M.A. Hindi, B.Ed., CBSE Grammar Specialist' },
  { id: 14, name: "Preeti Ma'am", subjects: 'English', stream: 'All Streams', qualification: 'M.A. English, B.Ed., Language & Literature Mentor' },
  { id: 15, name: 'Rishabh Sir', subjects: 'Accountancy', stream: 'Commerce', qualification: 'M.Com, F.C.A., Advanced Accounting' },
  { id: 16, name: "Zeel Ma'am", subjects: 'Social Science (SS)', stream: 'Secondary (9th & 10th)', qualification: 'M.A., B.Ed., Social Science Specialist' },
]

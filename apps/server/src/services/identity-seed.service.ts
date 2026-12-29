import type { KnowledgeCategory, ProjectKnowledgeProfile } from '@jd-ai/shared';
import { createKnowledgeItem, listKnowledgeItems } from './knowledge.service.js';

interface BaselineKnowledgeSeed {
  title: string;
  category: KnowledgeCategory;
  summary: string;
  content: string;
  tags: string[];
  sourceUrl?: string;
  projectDetails?: ProjectKnowledgeProfile;
}

const VERIFIED_BASELINE_ITEMS: BaselineKnowledgeSeed[] = [
  {
    title: 'Personal Profile & Biography — Dhinesh Jayavel',
    category: 'personal_introduction',
    summary: 'Core digital identity profile of Dhinesh Jayavel (Dhinesh J)',
    content:
      'Dhinesh Jayavel (also styled Dhinesh J) is an Information Technology (B.Tech IT) student and Full Stack Web Developer based in Coimbatore and Dharmapuri, Tamil Nadu, India. He focuses on building responsive full-stack web applications, applied AI solutions, and clean UI/UX digital experiences. Contact email: dhineshjayavel35@gmail.com.',
    tags: ['Dhinesh Jayavel', 'Dhinesh J', 'Biography', 'Full Stack Developer', 'IT Student'],
  },
  {
    title: 'Personal Portfolio Websites — Previous vs Current Versions',
    category: 'portfolio_and_social_links',
    summary: 'Distinguishes Dhinesh Jayavel earlier portfolio and latest portfolio websites',
    content: [
      'Dhinesh Jayavel maintains two distinct versions of his personal portfolio website:',
      '1. Portfolio 1 – Previous Portfolio (Older Version): https://dhinesh-profile-plum.vercel.app/ — His earlier personal portfolio showcasing his initial web development journey.',
      '2. Portfolio 2 – Current Portfolio (Latest Version): https://dhinesh-jayavel-2.vercel.app/ — His latest personal portfolio showcasing his technical skills, software projects, development experience, and UI/UX capabilities.',
    ].join('\n'),
    tags: [
      'portfolio',
      'previous portfolio',
      'current portfolio',
      'dhinesh-profile-plum',
      'dhinesh-jayavel-2',
    ],
    sourceUrl: 'https://dhinesh-jayavel-2.vercel.app/',
  },
  {
    title: 'GitHub, LinkedIn & Instagram Profiles',
    category: 'portfolio_and_social_links',
    summary: 'Verified developer and social media links for Dhinesh Jayavel',
    content: [
      'GitHub Profile: https://github.com/dhinesh8023',
      'LinkedIn Profile: https://www.linkedin.com/in/dhinesh-j-129a66315',
      'Verified Instagram Accounts (Jayavel Events & Catering):',
      '- Jayavel Decorators Instagram (@jayavel_decorators_dpi): https://www.instagram.com/jayavel_decorators_dpi/?hl=en',
      '- Jayavel Catering Instagram (@jayavel_catering_dpi): https://www.instagram.com/jayavel_catering_dpi/?hl=en',
      'Personal Instagram account handle: Not yet provided in verified records.',
      'Email: dhineshjayavel35@gmail.com',
    ].join('\n'),
    tags: ['github', 'linkedin', 'instagram', 'contact', 'social links', 'dhinesh8023'],
    sourceUrl: 'https://github.com/dhinesh8023',
  },
  {
    title: 'Education & Academic Background — Dhinesh Jayavel',
    category: 'academic_background',
    summary: 'B.Tech IT at Hindusthan College of Engineering & Technology and school academics',
    content: [
      'B.Tech in Information Technology (2024–2028) — Hindusthan College of Engineering & Technology, Coimbatore (Current CGPA: 8.5 / 10). Coursework includes Data Structures & Algorithms, DBMS, Web Development, Computer Networks, and Operating Systems.',
      'Higher Secondary Certificate (12th Standard, 2023–2024) — Pachamuthu Matric Higher Secondary School, Dharmapuri (85%, Mathematics & Biology).',
      'Secondary School Leaving Certificate (10th Standard, 2021–2022) — Carmel Matriculation School, Dharmapuri (90%).',
    ].join('\n'),
    tags: ['education', 'btech', 'it', 'cgpa', 'hicet', 'coimbatore', 'dharmapuri'],
  },
  {
    title: 'Technical Skills, Languages & Tools',
    category: 'technical_skills',
    summary: 'Verified frontend, backend, database, and developer tools stack',
    content:
      'Programming & Frontend: HTML5, CSS3, JavaScript (ES6+), React.js, Tailwind CSS, Vite. Backend & APIs: Node.js, Express.js, Python, REST APIs. Databases: SQL, MySQL, MongoDB basics. Developer Tools & Platforms: Git, GitHub, VS Code, Figma, Postman, Vercel, Linux, npm.',
    tags: ['react', 'nodejs', 'express', 'javascript', 'python', 'sql', 'mongodb', 'tailwind', 'git'],
  },
  {
    title: 'Internships — Glowlogics & Saiket Systems',
    category: 'internships',
    summary: 'Completed web development internships',
    content: [
      '1. Web Development Internship at Glowlogics (Feb–May 2026): Developed responsive frontend features, worked with HTML, CSS, JavaScript, and DOM logic, and participated in code reviews and Git workflows.',
      '2. Web Development Internship at Saiket Systems (June–July 2026): Worked on client-side components, improved UI layouts and responsiveness, and contributed to frontend refactoring.',
      'Experience context: Verified internships completed during his undergraduate studies (distinct from full-time employment).',
    ].join('\n'),
    tags: ['internship', 'glowlogics', 'saiket systems', 'web development', 'experience'],
  },
  {
    title: 'Certifications, Achievements & Career Goals',
    category: 'achievements',
    summary: 'Hackathons, certifications, workshops, and career goals',
    content: [
      'Hackathons & Events: Hackace 2026 (National Level Hackathon participant), Smart India Hackathon (SIH-26190 participant), Entrepreneurship Development Cell (2025), Pumo Tech Workshop (2025), Be10x AI & Tech Workshop (2025).',
      'Certifications: Glowlogics Web Development Internship Certificate (Feb–May 2026), Saiket Systems Web Development Internship Certificate (June–July 2026), Glowlogics Full Stack Development Course, Infosys Springboard Python Foundation Certification (May 2026).',
      'Career Goals: Actively seeking an entry-level Software Engineer or Full-Stack / AI Developer internship or role to build impactful web and AI applications.',
    ].join('\n'),
    tags: ['hackace', 'sih', 'certificates', 'infosys', 'career goals', 'achievements'],
  },
  {
    title: 'Project 1 – Study Material',
    category: 'projects',
    summary: 'Study Material web application repository and live deployment',
    content:
      'Project 1 – Study Material. GitHub Repository: https://github.com/dhinesh8023/Study-Material | Live Website: https://study-material-6gje.vercel.app/. Documentation status: Detailed architecture, database specifications, and full problem/challenge breakdown have not yet been provided by the administrator.',
    tags: ['study material', 'project 1', 'github', 'vercel', '6gje'],
    sourceUrl: 'https://github.com/dhinesh8023/Study-Material',
    projectDetails: {
      overview:
        'Study Material web project created by Dhinesh Jayavel (full detailed technical breakdown pending administrator input).',
      githubUrl: 'https://github.com/dhinesh8023/Study-Material',
      liveUrl: 'https://study-material-6gje.vercel.app/',
      developmentStatus: 'pending_details',
    },
  },
  {
    title: 'Project 2 – Internship Mini Builds (Intern_2)',
    category: 'projects',
    summary: 'Collection of mini projects and practical development builds during internship',
    content:
      'Project 2 – Internship Mini Builds (Repository: Intern_2). GitHub Repository: https://github.com/dhinesh8023/Intern_2 | Purpose: A collection of mini projects and practical development builds completed during Dhinesh internship learning journey (including To-Do Web App, Web of JD Blog Platform, Grade Calculator, E-Commerce Product Card, Interactive Quiz App, and Adaptive Landing Page). Live URL: Not provided (to be provided if applicable). Detailed technical breakdown pending.',
    tags: ['intern_2', 'internship mini builds', 'mini projects', 'project 2'],
    sourceUrl: 'https://github.com/dhinesh8023/Intern_2',
    projectDetails: {
      overview:
        'A collection of mini projects and practical development builds completed during Dhinesh Jayavel internship learning journey.',
      githubUrl: 'https://github.com/dhinesh8023/Intern_2',
      developmentStatus: 'pending_details',
    },
  },
  {
    title: 'Project 3 – Campus-L-T (Campus Lost and Found)',
    category: 'projects',
    summary: 'Campus-L-T (Campus Lost and Found) GitHub repository and live site',
    content:
      'Project 3 – Campus-L-T (Campus Lost and Found). GitHub Repository: https://github.com/dhinesh8023/Campus-L-T | Live Website: https://campus-l-t-liard.vercel.app/. Documentation status: Detailed architecture, database details, and full project documentation will be provided separately by the administrator; do not assume unprovided specs.',
    tags: ['campus-l-t', 'campus lost and found', 'lost and found', 'project 3', 'liard'],
    sourceUrl: 'https://github.com/dhinesh8023/Campus-L-T',
    projectDetails: {
      overview:
        'Campus-L-T (Campus Lost and Found) software project by Dhinesh Jayavel (detailed technical specifications pending administrator input).',
      githubUrl: 'https://github.com/dhinesh8023/Campus-L-T',
      liveUrl: 'https://campus-l-t-liard.vercel.app/',
      developmentStatus: 'pending_details',
    },
  },
  {
    title: 'Project 4 – Jayavel Event Decorators',
    category: 'projects',
    summary: 'Website project for Jayavel Wedding Events and Catering',
    content:
      'Project 4 – Jayavel Event Decorators. GitHub Repository: https://github.com/dhinesh8023/Jayavel-event-decorators | Purpose: A website project for Jayavel Wedding Events and Catering. Live Website: To be provided separately if required. Detailed technical specifications are pending administrator input.',
    tags: ['jayavel event decorators', 'jayavel wedding events', 'catering', 'project 4'],
    sourceUrl: 'https://github.com/dhinesh8023/Jayavel-event-decorators',
    projectDetails: {
      overview: 'A website project for Jayavel Wedding Events and Catering.',
      githubUrl: 'https://github.com/dhinesh8023/Jayavel-event-decorators',
      developmentStatus: 'pending_details',
    },
  },
  {
    title: 'Project 5 – Drive with Legal AI',
    category: 'projects',
    summary: 'Drive with Legal AI repository and live Vercel deployment',
    content:
      'Project 5 – Drive with Legal AI. GitHub Repository: https://github.com/dhinesh8023/Drive-with-Legal-using-AI | Live Website: https://drive-legal-ai-gray.vercel.app/. Documentation status: Full technical architecture, database details, and individual contribution details have not yet been provided by the administrator.',
    tags: ['drive with legal ai', 'drive legal ai', 'legal ai', 'project 5'],
    sourceUrl: 'https://github.com/dhinesh8023/Drive-with-Legal-using-AI',
    projectDetails: {
      overview:
        'Drive with Legal AI project by Dhinesh Jayavel (full detailed project explanation pending administrator input).',
      githubUrl: 'https://github.com/dhinesh8023/Drive-with-Legal-using-AI',
      liveUrl: 'https://drive-legal-ai-gray.vercel.app/',
      developmentStatus: 'pending_details',
    },
  },
];

let seedRunDone = false;

export async function ensurePersonalIdentitySeeded(): Promise<{
  seededCount: number;
  totalItems: number;
}> {
  if (seedRunDone) {
    const all = await listKnowledgeItems();
    return { seededCount: 0, totalItems: all.length };
  }

  const existing = await listKnowledgeItems();
  const existingTitles = new Set(existing.map((i) => i.title.trim().toLowerCase()));
  let seededCount = 0;

  for (const entry of VERIFIED_BASELINE_ITEMS) {
    if (existingTitles.has(entry.title.trim().toLowerCase())) continue;
    await createKnowledgeItem({
      title: entry.title,
      category: entry.category,
      content: entry.content,
      summary: entry.summary,
      tags: entry.tags,
      verificationStatus: 'verified',
      isPublic: true,
      allowPublicOverride: false,
      ragEnabled: true,
      sourceUrl: entry.sourceUrl ?? null,
      projectDetails: entry.projectDetails ?? null,
    });
    seededCount += 1;
  }

  seedRunDone = true;
  return { seededCount, totalItems: existing.length + seededCount };
}

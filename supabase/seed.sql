-- ============================================================================
-- JD-AI — Verified Personal Knowledge, Portfolios & Projects Baseline Seed
-- Run after 0001, 0002, and 0003 migrations.
-- Embeddings are synced automatically when the server starts or items are updated.
-- ============================================================================

INSERT INTO public.knowledge_items (
  title,
  category,
  content,
  summary,
  tags,
  verification_status,
  is_public,
  rag_enabled,
  source_url,
  verified_at
)
VALUES
  (
    'Personal Profile & Biography — Dhinesh Jayavel',
    'personal_introduction',
    'Dhinesh Jayavel (Dhinesh J) is an Information Technology (B.Tech IT) student and Full Stack Web Developer based in Coimbatore and Dharmapuri, Tamil Nadu, India. Contact: dhineshjayavel35@gmail.com.',
    'Core digital identity profile of Dhinesh Jayavel',
    ARRAY['Dhinesh Jayavel', 'Biography', 'Full Stack Developer'],
    'verified',
    TRUE,
    TRUE,
    NULL,
    timezone('utc', now())
  ),
  (
    'Personal Portfolio Websites — Previous vs Current Versions',
    'portfolio_and_social_links',
    E'Portfolio 1 – Previous Portfolio (Older Version): https://dhinesh-profile-plum.vercel.app/ — Earlier personal portfolio showcasing initial development journey.\nPortfolio 2 – Current Portfolio (Latest Version): https://dhinesh-jayavel-2.vercel.app/ — Latest personal portfolio showcasing technical skills, projects, development experience, and UI/UX capabilities.',
    'Distinguishes previous vs current personal portfolio versions',
    ARRAY['portfolio', 'previous portfolio', 'current portfolio'],
    'verified',
    TRUE,
    TRUE,
    'https://dhinesh-jayavel-2.vercel.app/',
    timezone('utc', now())
  ),
  (
    'GitHub, LinkedIn & Instagram Profiles',
    'portfolio_and_social_links',
    E'GitHub: https://github.com/dhinesh8023\nLinkedIn: https://www.linkedin.com/in/dhinesh-j-129a66315\nInstagram (@jayavel_decorators_dpi): https://www.instagram.com/jayavel_decorators_dpi/?hl=en\nInstagram (@jayavel_catering_dpi): https://www.instagram.com/jayavel_catering_dpi/?hl=en',
    'Verified GitHub, LinkedIn, and business Instagram links',
    ARRAY['github', 'linkedin', 'instagram', 'social links'],
    'verified',
    TRUE,
    TRUE,
    'https://github.com/dhinesh8023',
    timezone('utc', now())
  ),
  (
    'Project 1 – Study Material',
    'projects',
    'Project 1 – Study Material. GitHub: https://github.com/dhinesh8023/Study-Material | Live Website: https://study-material-6gje.vercel.app/',
    'Study Material repository and Vercel deployment',
    ARRAY['study material', 'project 1'],
    'verified',
    TRUE,
    TRUE,
    'https://github.com/dhinesh8023/Study-Material',
    timezone('utc', now())
  ),
  (
    'Project 2 – Internship Mini Builds (Intern_2)',
    'projects',
    'Project 2 – Internship Mini Builds (Intern_2). GitHub: https://github.com/dhinesh8023/Intern_2 | Purpose: Collection of mini projects and practical development builds completed during internship learning journey.',
    'Intern_2 internship mini builds collection',
    ARRAY['intern_2', 'internship mini builds', 'project 2'],
    'verified',
    TRUE,
    TRUE,
    'https://github.com/dhinesh8023/Intern_2',
    timezone('utc', now())
  ),
  (
    'Project 3 – Campus-L-T (Campus Lost and Found)',
    'projects',
    'Project 3 – Campus-L-T (Campus Lost and Found). GitHub: https://github.com/dhinesh8023/Campus-L-T | Live Website: https://campus-l-t-liard.vercel.app/',
    'Campus-L-T repository and live deployment',
    ARRAY['campus-l-t', 'campus lost and found', 'project 3'],
    'verified',
    TRUE,
    TRUE,
    'https://github.com/dhinesh8023/Campus-L-T',
    timezone('utc', now())
  ),
  (
    'Project 4 – Jayavel Event Decorators',
    'projects',
    'Project 4 – Jayavel Event Decorators. GitHub: https://github.com/dhinesh8023/Jayavel-event-decorators | Purpose: Website project for Jayavel Wedding Events and Catering.',
    'Jayavel Event Decorators repository',
    ARRAY['jayavel event decorators', 'catering', 'project 4'],
    'verified',
    TRUE,
    TRUE,
    'https://github.com/dhinesh8023/Jayavel-event-decorators',
    timezone('utc', now())
  ),
  (
    'Project 5 – Drive with Legal AI',
    'projects',
    'Project 5 – Drive with Legal AI. GitHub: https://github.com/dhinesh8023/Drive-with-Legal-using-AI | Live Website: https://drive-legal-ai-gray.vercel.app/',
    'Drive with Legal AI repository and live deployment',
    ARRAY['drive with legal ai', 'legal ai', 'project 5'],
    'verified',
    TRUE,
    TRUE,
    'https://github.com/dhinesh8023/Drive-with-Legal-using-AI',
    timezone('utc', now())
  )
ON CONFLICT DO NOTHING;

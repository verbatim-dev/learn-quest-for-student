/**
 * Real syllabus banks per exam.
 * Used both by the UI (blueprint panel, topic suggestions, paper length)
 * and by the AI prompt builder so generated questions match actual papers.
 */

export type PaperSection = { name: string; questions: number; marksPerQ?: number };

export type ExamBlueprint = {
  /** Official-ish body / label shown to the student. */
  label: string;
  /** Subjects that actually appear in this exam's paper. */
  subjects: string[];
  /** Subject → real syllabus units, in official order where possible. */
  units: Record<string, string[]>;
  paper: {
    durationMin: number;
    /** Full paper length (may be larger than the 50-question generation cap). */
    questions: number;
    sections: PaperSection[];
    marking?: string;
  };
  notes?: string;
};

const PHYSICS_11_12 = [
  "Units, Dimensions & Measurement", "Kinematics", "Laws of Motion", "Work, Energy & Power",
  "Rotational Motion", "Gravitation", "Properties of Solids & Liquids", "Thermodynamics",
  "Kinetic Theory of Gases", "Oscillations & Waves", "Electrostatics", "Current Electricity",
  "Magnetic Effects of Current & Magnetism", "Electromagnetic Induction & AC",
  "Electromagnetic Waves", "Optics", "Dual Nature of Matter & Radiation",
  "Atoms & Nuclei", "Semiconductor Electronics",
];

const CHEMISTRY_11_12 = [
  "Some Basic Concepts of Chemistry", "Structure of Atom", "Classification of Elements & Periodicity",
  "Chemical Bonding & Molecular Structure", "States of Matter", "Thermodynamics", "Equilibrium",
  "Redox Reactions", "Solutions", "Electrochemistry", "Chemical Kinetics", "Surface Chemistry",
  "p-Block Elements", "d- and f-Block Elements", "Coordination Compounds",
  "Haloalkanes & Haloarenes", "Alcohols, Phenols & Ethers", "Aldehydes, Ketones & Carboxylic Acids",
  "Amines", "Biomolecules", "Polymers", "Chemistry in Everyday Life",
];

const BIOLOGY_11_12 = [
  "Diversity in Living World", "Structural Organisation in Plants & Animals",
  "Cell Structure & Function", "Plant Physiology", "Human Physiology",
  "Reproduction", "Genetics & Evolution", "Biology & Human Welfare",
  "Biotechnology & its Applications", "Ecology & Environment",
];

const MATH_11_12 = [
  "Sets, Relations & Functions", "Complex Numbers & Quadratic Equations",
  "Matrices & Determinants", "Permutations & Combinations", "Binomial Theorem",
  "Sequences & Series", "Limits, Continuity & Differentiability",
  "Integral Calculus", "Differential Equations", "Coordinate Geometry",
  "Three Dimensional Geometry", "Vector Algebra", "Statistics & Probability",
  "Trigonometry", "Mathematical Reasoning",
];

const MATH_PRIMARY = ["Numbers & Place Value", "Addition & Subtraction", "Multiplication & Division", "Fractions & Decimals", "Shapes & Geometry", "Measurement", "Time & Money", "Data Handling & Patterns"];
const MATH_MIDDLE = ["Integers & Rational Numbers", "Algebraic Expressions", "Linear Equations", "Ratio, Proportion & Percentage", "Geometry & Constructions", "Mensuration", "Statistics & Probability", "Exponents & Powers"];
const SCIENCE_PRIMARY = ["Living & Non-living Things", "Plants Around Us", "Animals & Their Homes", "Human Body & Health", "Food & Nutrition", "Water, Air & Weather", "Light, Sound & Force", "Earth & Sky"];
const SCIENCE_MIDDLE = ["Nutrition in Plants & Animals", "Heat & Temperature", "Acids, Bases & Salts", "Motion & Time", "Electricity & Circuits", "Light & Reflection", "Reproduction in Organisms", "Natural Resources"];
const ENGLISH_SCHOOL = ["Reading Comprehension", "Grammar: Parts of Speech", "Tenses", "Vocabulary & Spelling", "Sentence Building", "Writing: Paragraphs & Letters", "Poems & Stories"];
const SOCIAL_PRIMARY = ["My Family & Neighbourhood", "Festivals & Culture", "Maps & Directions", "Our Environment", "Community Helpers", "Famous Places & People"];
const SOCIAL_MIDDLE = ["Ancient Civilisations", "Medieval History", "Modern History & Freedom", "Physical Geography", "Civics & Government", "Economics Basics"];
const HINDI_SCHOOL = ["वर्णमाला और मात्राएँ", "संज्ञा, सर्वनाम, विशेषण", "क्रिया और काल", "अपठित गद्यांश", "निबंध और पत्र लेखन", "कविता और कहानी"];

/** Build a school-grade blueprint from shared unit lists. */
function gradeBank(grade: number, math: string[], science: string[], social: string[]): ExamBlueprint {
  return {
    label: `School — Grade ${grade}`,
    subjects: ["Math", "Science", "English", "Social Studies", "Hindi"],
    units: { Math: math, Science: science, English: ENGLISH_SCHOOL, "Social Studies": social, Hindi: HINDI_SCHOOL },
    paper: {
      durationMin: 60, questions: 30,
      sections: [
        { name: "Math", questions: 8, marksPerQ: 1 },
        { name: "Science", questions: 8, marksPerQ: 1 },
        { name: "English", questions: 6, marksPerQ: 1 },
        { name: "Social Studies", questions: 4, marksPerQ: 1 },
        { name: "Hindi", questions: 4, marksPerQ: 1 },
      ],
      marking: "+1 correct, no negative marking.",
    },
    notes: `Age-appropriate Grade ${grade} school curriculum (NCERT-style). Keep language simple and encouraging.`,
  };
}

export const EXAM_BANKS: Record<string, ExamBlueprint> = {
  "Grade 1": gradeBank(1, MATH_PRIMARY.slice(0, 5), SCIENCE_PRIMARY.slice(0, 5), SOCIAL_PRIMARY),
  "Grade 2": gradeBank(2, MATH_PRIMARY.slice(0, 6), SCIENCE_PRIMARY.slice(0, 6), SOCIAL_PRIMARY),
  "Grade 3": gradeBank(3, MATH_PRIMARY, SCIENCE_PRIMARY, SOCIAL_PRIMARY),
  "Grade 4": gradeBank(4, MATH_PRIMARY, SCIENCE_PRIMARY, SOCIAL_PRIMARY),
  "Grade 5": gradeBank(5, MATH_PRIMARY, SCIENCE_PRIMARY, SOCIAL_PRIMARY),
  "Grade 6": gradeBank(6, MATH_MIDDLE, SCIENCE_MIDDLE, SOCIAL_MIDDLE),
  "Grade 7": gradeBank(7, MATH_MIDDLE, SCIENCE_MIDDLE, SOCIAL_MIDDLE),
  "Grade 8": gradeBank(8, MATH_MIDDLE, SCIENCE_MIDDLE, SOCIAL_MIDDLE),
  "Grade 9": gradeBank(9, [...MATH_MIDDLE, "Polynomials", "Coordinate Geometry"], [...SCIENCE_MIDDLE, "Atoms & Molecules", "Gravitation"], SOCIAL_MIDDLE),
  "Grade 10": gradeBank(10, ["Real Numbers", "Polynomials", "Quadratic Equations", "Arithmetic Progressions", "Triangles & Circles", "Trigonometry", "Statistics & Probability"], ["Chemical Reactions", "Acids, Bases & Salts", "Metals & Non-metals", "Life Processes", "Electricity", "Light & Optics", "Heredity & Evolution"], SOCIAL_MIDDLE),
  "Grade 11": gradeBank(11, MATH_11_12.slice(0, 8), [...PHYSICS_11_12.slice(0, 8), ...CHEMISTRY_11_12.slice(0, 6)], SOCIAL_MIDDLE),
  "Grade 12": gradeBank(12, MATH_11_12, [...PHYSICS_11_12.slice(8), ...CHEMISTRY_11_12.slice(6, 14)], SOCIAL_MIDDLE),
  JEE: {
    label: "JEE Main / Advanced (NTA · engineering)",
    subjects: ["Physics", "Chemistry", "Math"],
    units: { Physics: PHYSICS_11_12, Chemistry: CHEMISTRY_11_12, Math: MATH_11_12 },
    paper: {
      durationMin: 180, questions: 75,
      sections: [
        { name: "Physics", questions: 25, marksPerQ: 4 },
        { name: "Chemistry", questions: 25, marksPerQ: 4 },
        { name: "Mathematics", questions: 25, marksPerQ: 4 },
      ],
      marking: "+4 correct, −1 wrong (MCQ). Numerical-value questions carry no negative marking.",
    },
    notes: "Class 11 + 12 NCERT scope only. Heavy on multi-concept application and calculation speed.",
  },
  NEET: {
    label: "NEET-UG (NTA · medical)",
    subjects: ["Physics", "Chemistry", "Biology"],
    units: { Physics: PHYSICS_11_12, Chemistry: CHEMISTRY_11_12, Biology: BIOLOGY_11_12 },
    paper: {
      durationMin: 200, questions: 180,
      sections: [
        { name: "Physics", questions: 45, marksPerQ: 4 },
        { name: "Chemistry", questions: 45, marksPerQ: 4 },
        { name: "Botany + Zoology", questions: 90, marksPerQ: 4 },
      ],
      marking: "+4 correct, −1 wrong.",
    },
    notes: "Strictly NCERT Class 11–12. Biology is ~50% of the paper and rewards precise factual recall.",
  },
  UPSC: {
    label: "UPSC Civil Services Prelims (GS Paper I)",
    subjects: ["History", "Geography", "Economics", "General Knowledge", "Sociology"],
    units: {
      History: ["Ancient India", "Medieval India", "Modern India & Freedom Struggle", "Art & Culture", "World History"],
      Geography: ["Physical Geography", "Indian Geography", "World Geography", "Resources & Industry", "Mapping & Climate"],
      Economics: ["Basic Economic Concepts", "Indian Economy & Planning", "Budget & Fiscal Policy", "Banking & Monetary Policy", "External Sector"],
      "General Knowledge": ["Indian Polity & Governance", "Constitution", "Environment & Ecology", "Science & Tech in Current Affairs", "Schemes & Current Events"],
      Sociology: ["Social Justice", "Social Issues in India", "Welfare & Development", "Population & Demography"],
    },
    paper: {
      durationMin: 120, questions: 100,
      sections: [{ name: "General Studies I", questions: 100, marksPerQ: 2 }],
      marking: "+2 correct, −0.66 wrong.",
    },
    notes: "Statement-based, multi-statement 'how many are correct' and assertion style. Analytical elimination matters more than recall.",
  },
  CAT: {
    label: "CAT (IIM · MBA entrance)",
    subjects: ["Math", "English", "General Knowledge"],
    units: {
      Math: ["Arithmetic (ratio, time-work, mixtures)", "Percentages & Profit-Loss", "Algebra", "Geometry & Mensuration", "Number System", "Modern Math (P&C, probability)", "Data Interpretation", "Logical Reasoning puzzles"],
      English: ["Reading Comprehension", "Para Summary", "Para Jumbles", "Odd Sentence Out", "Critical Reasoning"],
      "General Knowledge": ["Quantitative estimation", "Business awareness (non-scoring practice)"],
    },
    paper: {
      durationMin: 120, questions: 68,
      sections: [
        { name: "VARC", questions: 24, marksPerQ: 3 },
        { name: "DILR", questions: 22, marksPerQ: 3 },
        { name: "QA", questions: 22, marksPerQ: 3 },
      ],
      marking: "+3 correct, −1 wrong (MCQ). TITA questions have no negative marking.",
    },
    notes: "Sectional time limits. Questions are shortcut-driven with heavy time pressure.",
  },
  GATE: {
    label: "GATE (IISc/IIT · engineering PG)",
    subjects: ["Math", "Physics", "Computer Science", "Coding"],
    units: {
      Math: ["Linear Algebra", "Calculus", "Differential Equations", "Probability & Statistics", "Numerical Methods", "Discrete Mathematics"],
      Physics: ["Engineering Mechanics", "Thermodynamics", "Electromagnetism", "Signals & Systems"],
      "Computer Science": ["Digital Logic", "Computer Organisation & Architecture", "Programming & Data Structures", "Algorithms", "Theory of Computation", "Compiler Design", "Operating Systems", "Databases", "Computer Networks"],
      Coding: ["C programming", "Recursion & Pointers", "Data Structures implementation", "Complexity analysis"],
    },
    paper: {
      durationMin: 180, questions: 65,
      sections: [
        { name: "General Aptitude", questions: 10, marksPerQ: 1 },
        { name: "Core Subject", questions: 55, marksPerQ: 2 },
      ],
      marking: "MCQ: −1/3 of the marks for a wrong answer. MSQ & NAT: no negative marking.",
    },
    notes: "Numerical answer type questions are common; expect derivation-level depth.",
  },
  "NET-JRF": {
    label: "UGC NET / JRF (Paper I + subject paper)",
    subjects: ["English", "Sociology", "Economics", "History", "Philosophy", "Psychology", "Computer Science"],
    units: {
      English: ["Literary Criticism & Theory", "British Literature by period", "Indian English Literature", "American Literature", "Rhetoric & Prosody"],
      Sociology: ["Sociological Theory", "Research Methods & Statistics", "Social Stratification", "Kinship, Family & Marriage", "Social Change & Development", "Indian Society"],
      Economics: ["Micro Economics", "Macro Economics", "Statistics & Econometrics", "Indian Economy", "Growth & Development", "Public Economics"],
      History: ["Historiography", "Ancient India", "Medieval India", "Modern India", "World History", "Archaeology & Sources"],
      Philosophy: ["Indian Philosophy schools", "Western Philosophy", "Logic", "Ethics", "Epistemology & Metaphysics"],
      Psychology: ["Research Methodology & Statistics", "Biological Bases of Behaviour", "Cognitive Psychology", "Personality & Individual Differences", "Social Psychology", "Applied Psychology"],
      "Computer Science": ["Discrete Structures", "Data Structures & Algorithms", "DBMS", "Operating Systems", "Computer Networks", "Software Engineering", "AI & ML basics"],
    },
    paper: {
      durationMin: 180, questions: 150,
      sections: [
        { name: "Paper I — Teaching & Research Aptitude", questions: 50, marksPerQ: 2 },
        { name: "Paper II — Subject", questions: 100, marksPerQ: 2 },
      ],
      marking: "+2 correct, no negative marking.",
    },
    notes: "Post-graduate depth: theorists, dates, definitions, matching and assertion-reason items.",
  },
  TET: {
    label: "TET / CTET (teacher eligibility)",
    subjects: ["Psychology", "Math", "Science", "English", "Hindi", "Sociology"],
    units: {
      Psychology: ["Child Development", "Learning & Pedagogy", "Inclusive Education", "Assessment & Evaluation", "Piaget, Vygotsky & Kohlberg"],
      Math: ["Number System", "Fractions & Decimals", "Geometry & Measurement", "Data Handling", "Pedagogy of Mathematics"],
      Science: ["Food & Nutrition", "Materials", "The Living World", "Moving Things & Energy", "Natural Phenomena", "Pedagogy of Science"],
      English: ["Comprehension", "Grammar & Usage", "Language Acquisition Theories", "Teaching of Language Skills"],
      Hindi: ["अपठित गद्यांश", "व्याकरण", "भाषा शिक्षण की विधियाँ", "बाल साहित्य"],
      Sociology: ["Environmental Studies", "Social & Political Life", "Community & School"],
    },
    paper: {
      durationMin: 150, questions: 150,
      sections: [
        { name: "Child Development & Pedagogy", questions: 30, marksPerQ: 1 },
        { name: "Language I", questions: 30, marksPerQ: 1 },
        { name: "Language II", questions: 30, marksPerQ: 1 },
        { name: "Mathematics", questions: 30, marksPerQ: 1 },
        { name: "Environmental Studies / Science", questions: 30, marksPerQ: 1 },
      ],
      marking: "+1 correct, no negative marking.",
    },
    notes: "Pedagogy-first: every content question should test how to teach or diagnose learning.",
  },
  CLAT: {
    label: "CLAT (national law universities)",
    subjects: ["English", "General Knowledge", "Math", "Economics", "Philosophy"],
    units: {
      English: ["Passage-based Comprehension", "Inference & Tone", "Vocabulary in context"],
      "General Knowledge": ["Current Affairs", "Static GK", "Legal news & judgments"],
      Math: ["Elementary Mathematics", "Percentages, Ratio & Averages", "Data-based passage questions"],
      Economics: ["Basic Economics in legal-passage form"],
      Philosophy: ["Legal Reasoning", "Principle-Fact application", "Logical Reasoning", "Assumptions & Conclusions"],
    },
    paper: {
      durationMin: 120, questions: 120,
      sections: [
        { name: "English Language", questions: 24, marksPerQ: 1 },
        { name: "Current Affairs & GK", questions: 32, marksPerQ: 1 },
        { name: "Legal Reasoning", questions: 32, marksPerQ: 1 },
        { name: "Logical Reasoning", questions: 24, marksPerQ: 1 },
        { name: "Quantitative Techniques", questions: 14, marksPerQ: 1 },
      ],
      marking: "+1 correct, −0.25 wrong.",
    },
    notes: "Everything is passage-based; questions must be answerable from a given principle or passage logic.",
  },
  NDA: {
    label: "NDA (UPSC · defence academy)",
    subjects: ["Math", "Physics", "Chemistry", "History", "Geography", "English", "General Knowledge"],
    units: {
      Math: ["Algebra & Sets", "Matrices & Determinants", "Trigonometry", "Analytical Geometry (2D & 3D)", "Differential Calculus", "Integral Calculus & Differential Equations", "Vector Algebra", "Statistics & Probability"],
      Physics: ["Motion & Laws", "Work, Power & Energy", "Heat & Thermodynamics", "Sound & Light", "Magnetism & Electricity", "Simple Machines & Measurement"],
      Chemistry: ["Physical & Chemical Changes", "Elements, Mixtures & Compounds", "Acids, Bases & Salts", "Carbon & its forms", "Fertilisers & Everyday Chemistry"],
      History: ["Freedom Movement", "Constitution & Governance", "Great Personalities", "Panchayati Raj & Five Year Plans"],
      Geography: ["Earth & its Motion", "Atmosphere & Climate", "Ocean Currents & Tides", "Indian Agriculture & Resources", "Map Reading"],
      English: ["Grammar & Usage", "Vocabulary", "Comprehension", "Cohesion & Sentence Ordering"],
      "General Knowledge": ["Current Events", "Defence awareness"],
    },
    paper: {
      durationMin: 150, questions: 270,
      sections: [
        { name: "Mathematics", questions: 120, marksPerQ: 2.5 },
        { name: "General Ability Test", questions: 150, marksPerQ: 4 },
      ],
      marking: "Negative marking of one-third of the marks per wrong answer.",
    },
    notes: "Class 11–12 level Maths plus wide-range GAT covering English, science and current affairs.",
  },
  "SSC CGL": {
    label: "SSC CGL (Tier I)",
    subjects: ["Math", "English", "General Knowledge", "Philosophy"],
    units: {
      Math: ["Number System", "Percentage, Profit & Loss", "Ratio & Proportion", "Time, Speed & Work", "Averages & Mixtures", "Algebra", "Geometry & Mensuration", "Trigonometry", "Data Interpretation"],
      English: ["Spotting Errors", "Fill in the Blanks", "Synonyms & Antonyms", "Idioms & Phrases", "One-word Substitution", "Active-Passive & Narration", "Comprehension & Cloze"],
      "General Knowledge": ["Indian History", "Geography", "Polity", "Economy", "General Science", "Static GK & Current Affairs"],
      Philosophy: ["Analogy & Classification", "Series", "Coding-Decoding", "Syllogism", "Blood Relations", "Non-verbal Reasoning"],
    },
    paper: {
      durationMin: 60, questions: 100,
      sections: [
        { name: "General Intelligence & Reasoning", questions: 25, marksPerQ: 2 },
        { name: "General Awareness", questions: 25, marksPerQ: 2 },
        { name: "Quantitative Aptitude", questions: 25, marksPerQ: 2 },
        { name: "English Comprehension", questions: 25, marksPerQ: 2 },
      ],
      marking: "+2 correct, −0.5 wrong.",
    },
    notes: "Speed exam: 100 questions in 60 minutes. Favour shortcut-solvable items.",
  },
  SAT: {
    label: "SAT (College Board · digital adaptive)",
    subjects: ["Math", "English", "Literature"],
    units: {
      Math: ["Algebra (linear equations & systems)", "Advanced Math (quadratics, polynomials, exponentials)", "Problem Solving & Data Analysis", "Geometry & Trigonometry"],
      English: ["Information & Ideas", "Craft & Structure", "Expression of Ideas", "Standard English Conventions"],
      Literature: ["Literary passage analysis", "Rhetorical synthesis"],
    },
    paper: {
      durationMin: 134, questions: 98,
      sections: [
        { name: "Reading & Writing (2 modules)", questions: 54, marksPerQ: 1 },
        { name: "Math (2 modules)", questions: 44, marksPerQ: 1 },
      ],
      marking: "No negative marking; scored 400–1600.",
    },
    notes: "Short evidence-based passages, calculator allowed throughout Math, adaptive second module.",
  },
  GRE: {
    label: "GRE General Test",
    subjects: ["Math", "English"],
    units: {
      Math: ["Arithmetic", "Algebra", "Geometry", "Data Analysis & Statistics", "Quantitative Comparison"],
      English: ["Reading Comprehension", "Text Completion", "Sentence Equivalence", "Argument Analysis"],
    },
    paper: {
      durationMin: 118, questions: 54,
      sections: [
        { name: "Verbal Reasoning (2 sections)", questions: 27, marksPerQ: 1 },
        { name: "Quantitative Reasoning (2 sections)", questions: 27, marksPerQ: 1 },
      ],
      marking: "No negative marking; 130–170 per section.",
    },
    notes: "High-level vocabulary in context and quantitative-comparison logic.",
  },
  GMAT: {
    label: "GMAT Focus Edition",
    subjects: ["Math", "English", "Business", "Economics"],
    units: {
      Math: ["Arithmetic & Number Properties", "Algebra", "Word Problems", "Rates & Ratios"],
      English: ["Reading Comprehension", "Critical Reasoning"],
      Business: ["Data Insights: Data Sufficiency", "Multi-source Reasoning", "Table & Graphics Analysis", "Two-part Analysis"],
      Economics: ["Quantitative business interpretation"],
    },
    paper: {
      durationMin: 135, questions: 64,
      sections: [
        { name: "Quantitative Reasoning", questions: 21, marksPerQ: 1 },
        { name: "Verbal Reasoning", questions: 23, marksPerQ: 1 },
        { name: "Data Insights", questions: 20, marksPerQ: 1 },
      ],
      marking: "Adaptive scoring, no negative marking.",
    },
    notes: "No geometry. Data Sufficiency and argument-structure reasoning dominate.",
  },
  IELTS: {
    label: "IELTS Academic",
    subjects: ["English"],
    units: {
      English: ["Listening: form completion, map labelling, multiple choice", "Academic Reading: matching headings, True/False/Not Given, summary completion", "Writing Task 1 (graph description)", "Writing Task 2 (argument essay)", "Speaking parts 1–3"],
    },
    paper: {
      durationMin: 165, questions: 80,
      sections: [
        { name: "Listening", questions: 40, marksPerQ: 1 },
        { name: "Academic Reading", questions: 40, marksPerQ: 1 },
      ],
      marking: "Raw score converted to band 0–9; no negative marking.",
    },
    notes: "Test question types verbatim (True/False/Not Given, matching headings), not general grammar drills.",
  },
  "Gaokao (China)": {
    label: "Gaokao 高考 (National College Entrance Exam)",
    subjects: ["Math", "Physics", "Chemistry", "Biology", "History", "Geography", "English"],
    units: {
      Math: ["Sets & Logic", "Functions & Derivatives", "Sequences", "Trigonometry & Solving Triangles", "Vectors", "Analytic Geometry (conics)", "Solid Geometry", "Probability & Statistics"],
      Physics: ["Mechanics", "Electromagnetism", "Thermal Physics", "Optics & Modern Physics", "Experimental Physics"],
      Chemistry: ["Chemical Reactions & Energy", "Electrochemistry", "Reaction Rate & Equilibrium", "Organic Chemistry", "Element Compounds", "Experiment Design"],
      Biology: ["Cell Molecules & Structure", "Metabolism", "Genetics & Heredity", "Evolution", "Homeostasis & Regulation", "Ecology"],
      History: ["Ancient Chinese History", "Modern Chinese History", "World History", "Historical Materials Analysis"],
      Geography: ["Natural Geography", "Human Geography", "Regional Development", "Map & Data Interpretation"],
      English: ["Reading Comprehension", "Cloze", "Grammar Filling", "Writing"],
    },
    paper: {
      durationMin: 120, questions: 22,
      sections: [
        { name: "Multiple Choice", questions: 12, marksPerQ: 5 },
        { name: "Fill in the Blank", questions: 4, marksPerQ: 5 },
        { name: "Extended Response", questions: 6, marksPerQ: 12 },
      ],
      marking: "150 marks per subject paper; stepwise marking on long answers.",
    },
    notes: "Fewer but much heavier questions; long multi-step derivations are normal.",
  },
};

/** Aliases so several exam labels can share one bank. */
const ALIASES: Record<string, string> = {
  "SSC CHSL": "SSC CGL",
  "IBPS PO": "SSC CGL",
  "SBI PO": "SSC CGL",
  "RRB NTPC": "SSC CGL",
  AFCAT: "NDA",
  CDS: "NDA",
  BITSAT: "JEE",
  VITEEE: "JEE",
  CUET: "JEE",
  "AIIMS Nursing": "NEET",
  MCAT: "NEET",
  JAM: "GATE",
  XAT: "CAT",
  MAT: "CAT",
  ACT: "SAT",
  "AP Exams": "SAT",
  "A-Levels": "SAT",
  "IB Diploma": "SAT",
  TOEFL: "IELTS",
  LSAT: "CLAT",
  Olympiad: "JEE",
  "Suneung / CSAT (Korea)": "Gaokao (China)",
  "EJU (Japan)": "Gaokao (China)",
};

export function getExamBank(exam: string): ExamBlueprint | null {
  if (!exam || exam === "None") return null;
  if (EXAM_BANKS[exam]) return EXAM_BANKS[exam];
  const alias = ALIASES[exam];
  return alias ? EXAM_BANKS[alias] : null;
}

/** Units for a subject inside an exam — falls back to the exam's largest subject. */
export function getExamUnits(exam: string, subject: string): { subject: string; units: string[] } | null {
  const bank = getExamBank(exam);
  if (!bank) return null;
  if (bank.units[subject]?.length) return { subject, units: bank.units[subject] };
  const best = Object.entries(bank.units).sort((a, b) => b[1].length - a[1].length)[0];
  return best ? { subject: best[0], units: best[1] } : null;
}

/** How long a generated practice paper should be, capped to what the AI can build in one go. */
export const PAPER_MAX_QUESTIONS = 50;
export function paperPlan(exam: string) {
  const bank = getExamBank(exam);
  const full = bank?.paper.questions ?? 30;
  const questions = Math.min(PAPER_MAX_QUESTIONS, Math.max(10, full));
  const durationMin = bank
    ? Math.max(10, Math.round((bank.paper.durationMin * questions) / bank.paper.questions))
    : Math.max(10, questions);
  return { questions, durationMin, bank };
}

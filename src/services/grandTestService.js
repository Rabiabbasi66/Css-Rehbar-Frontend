import { GRAND_TEST_RULES } from '../config/examRules';
import {
  COMPULSORY_SUBJECTS,
  MAX_OPTIONAL_MARKS,
  findOptionalSubjectById,
  validateOptionalSelection,
} from '../config/fpscSubjects';
import { simulateRequest } from './apiClient';
import { ADMIN_MCQ_TO_GRAND_SUBJECT, getApprovedMcqs } from './adminService';

/**
 * SAMPLE GRAND TEST SERVICE — Separate from the MPT.
 * Draws MCQs from every compulsory paper plus the candidate's chosen optional
 * subjects. Subjects flagged as weak areas (from previous MPT/Grand attempts)
 * receive a larger share of questions, controlled by GRAND_TEST_RULES.
 */

export const GRAND_TEST_BANK = {
  // Compulsory papers
  'english-essay': [
    {
      prompt: 'The most effective opening paragraph of a CSS essay should primarily:',
      options: [
        'State the thesis and frame the central argument',
        'List every reference the examiner expects',
        'Narrate a personal childhood story',
        'Repeat the essay prompt word for word',
      ],
      correctIndex: 0,
    },
    {
      prompt: 'Which element is essential in the conclusion of an analytical essay?',
      options: [
        'A completely new topic',
        'A synthesis of the argument with a forward-looking recommendation',
        'A longer restatement of the introduction',
        'A list of unrelated quotations',
      ],
      correctIndex: 1,
    },
    {
      prompt: 'A "transitional sentence" in an essay is used to:',
      options: [
        'Change the subject without warning',
        'Link one paragraph or idea logically to the next',
        'Introduce the bibliography',
        'Shorten the essay below the word limit',
      ],
      correctIndex: 1,
    },
  ],
  'english-precis': [
    {
      prompt: 'A CSS precis should ideally be reduced to what proportion of the original passage?',
      options: ['One-half', 'One-third', 'One-quarter', 'Two-thirds'],
      correctIndex: 1,
    },
    {
      prompt: 'Which of the following should be avoided while writing a precis?',
      options: [
        'Third-person indirect speech',
        'A concise, suitable title',
        'Personal comments and examples',
        'Logical sequence of ideas',
      ],
      correctIndex: 2,
    },
    {
      prompt: 'Choose the word closest in meaning to "MITIGATE":',
      options: ['Aggravate', 'Alleviate', 'Provoke', 'Complicate'],
      correctIndex: 1,
    },
  ],
  'general-science-ability': [
    {
      prompt: 'If a train travels 180 km in 3 hours, what is its average speed?',
      options: ['50 km/h', '55 km/h', '60 km/h', '65 km/h'],
      correctIndex: 2,
    },
    {
      prompt: 'Which vitamin is synthesized in human skin on exposure to sunlight?',
      options: ['Vitamin A', 'Vitamin B12', 'Vitamin C', 'Vitamin D'],
      correctIndex: 3,
    },
    {
      prompt: 'Complete the series: 2, 6, 12, 20, 30, ...',
      options: ['36', '40', '42', '44'],
      correctIndex: 2,
    },
  ],
  'current-affairs': [
    {
      prompt: 'Which regional connectivity project links western China to Gwadar Port?',
      options: ['INSTC', 'CPEC', 'TRACECA', 'BIMSTEC'],
      correctIndex: 1,
    },
    {
      prompt: 'The Indus River System Authority (IRSA) was established under the:',
      options: [
        'Indus Waters Treaty 1960',
        'Water Apportionment Accord 1991',
        'National Water Policy 2018',
        '1997 Act of Parliament',
      ],
      correctIndex: 1,
    },
    {
      prompt: 'Which UN body primarily coordinates global climate negotiations?',
      options: ['UNESCO', 'UNFCCC', 'UNCTAD', 'UNIDO'],
      correctIndex: 1,
    },
  ],
  'pakistan-affairs': [
    {
      prompt: 'The Objectives Resolution was passed by the Constituent Assembly in:',
      options: ['March 1949', 'August 1951', 'March 1956', 'June 1962'],
      correctIndex: 0,
    },
    {
      prompt: 'Article 153 of the 1973 Constitution establishes the:',
      options: [
        'Council of Common Interests (CCI)',
        'National Finance Commission (NFC)',
        'National Economic Council (NEC)',
        'Federal Public Service Commission (FPSC)',
      ],
      correctIndex: 0,
    },
    {
      prompt: 'Who was the first Governor-General of Pakistan?',
      options: ['Liaquat Ali Khan', 'Muhammad Ali Jinnah', 'Khawaja Nazimuddin', 'Iskander Mirza'],
      correctIndex: 1,
    },
  ],
  'islamic-studies': [
    {
      prompt: 'The Battle of Badr took place in which Hijri year?',
      options: ['1 AH', '2 AH', '3 AH', '5 AH'],
      correctIndex: 1,
    },
    {
      prompt: 'Which term refers to the sayings and practices of the Prophet Muhammad (PBUH)?',
      options: ['Qiyas', 'Sunnah', 'Ijma', 'Ijtihad'],
      correctIndex: 1,
    },
    {
      prompt: 'Which pillar of Islam involves fasting during the month of Ramadan?',
      options: ['Shahadah', 'Salah', 'Sawm', 'Hajj'],
      correctIndex: 2,
    },
  ],

  // Optional papers
  'accountancy-auditing': [
    {
      prompt: 'Which body sets International Financial Reporting Standards (IFRS)?',
      options: ['IASB', 'IMF', 'WTO', 'FASB only'],
      correctIndex: 0,
    },
    {
      prompt: 'Which of the following is an intangible asset?',
      options: ['Inventory', 'Goodwill', 'Machinery', 'Accounts receivable'],
      correctIndex: 1,
    },
  ],
  economics: [
    {
      prompt: 'Monetary policy in Pakistan is formulated by:',
      options: ['Ministry of Finance', 'State Bank of Pakistan', 'Planning Commission', 'FBR'],
      correctIndex: 1,
    },
    {
      prompt: 'Cross elasticity of demand measures responsiveness of demand for one good to a change in the:',
      options: ['Price of a related good', 'Consumer income', 'Cost of production', 'Tax rate'],
      correctIndex: 0,
    },
  ],
  'computer-science': [
    {
      prompt: 'What is the time complexity of binary search on a sorted array of n elements?',
      options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
      correctIndex: 1,
    },
    {
      prompt: 'Which protocol translates domain names into IP addresses?',
      options: ['FTP', 'DNS', 'SMTP', 'HTTP'],
      correctIndex: 1,
    },
  ],
  'political-science': [
    {
      prompt: 'Who defined politics as "who gets what, when, how"?',
      options: ['Harold Lasswell', 'Max Weber', 'John Locke', 'Karl Marx'],
      correctIndex: 0,
    },
    {
      prompt: 'In a parliamentary system, the executive is primarily accountable to:',
      options: ['The judiciary', 'The legislature', 'The military', 'The civil service'],
      correctIndex: 1,
    },
  ],
  'international-relations': [
    {
      prompt: 'How many permanent members does the UN Security Council have?',
      options: ['3', '5', '10', '15'],
      correctIndex: 1,
    },
    {
      prompt: 'Which treaty established the European Union?',
      options: ['Treaty of Versailles', 'Maastricht Treaty', 'Treaty of Rome', 'Lisbon Agreement 1949'],
      correctIndex: 1,
    },
  ],
  physics: [
    {
      prompt: 'The SI unit of force is the:',
      options: ['Joule', 'Watt', 'Newton', 'Pascal'],
      correctIndex: 2,
    },
    {
      prompt: 'Which of these electromagnetic waves has the shortest wavelength?',
      options: ['Radio waves', 'Microwaves', 'Visible light', 'X-rays'],
      correctIndex: 3,
    },
  ],
  chemistry: [
    {
      prompt: 'What is the pH of a neutral aqueous solution at 25°C?',
      options: ['0', '7', '10', '14'],
      correctIndex: 1,
    },
    {
      prompt: 'Which element has atomic number 6?',
      options: ['Nitrogen', 'Carbon', 'Oxygen', 'Boron'],
      correctIndex: 1,
    },
  ],
  'applied-mathematics': [
    {
      prompt: 'What is the derivative of sin x with respect to x?',
      options: ['cos x', '-cos x', 'sin x', '-sin x'],
      correctIndex: 0,
    },
    {
      prompt: 'Evaluate ∫ x dx:',
      options: ['x² + C', 'x²/2 + C', '2x + C', '1 + C'],
      correctIndex: 1,
    },
  ],
  'pure-mathematics': [
    {
      prompt: 'What is the fundamental period of sin x?',
      options: ['π', '2π', 'π/2', '4π'],
      correctIndex: 1,
    },
    {
      prompt: 'A square matrix with determinant zero is called:',
      options: ['Identity', 'Singular', 'Invertible', 'Orthogonal'],
      correctIndex: 1,
    },
  ],
  statistics: [
    {
      prompt: 'What is the mean of 2, 4, 6, 8, and 10?',
      options: ['4', '5', '6', '8'],
      correctIndex: 2,
    },
    {
      prompt: 'In a normal distribution, approximately what percentage of data lies within one standard deviation of the mean?',
      options: ['50%', '68%', '95%', '99.7%'],
      correctIndex: 1,
    },
  ],
  geology: [
    {
      prompt: 'Which mineral is the hardest on the Mohs scale?',
      options: ['Quartz', 'Diamond', 'Corundum', 'Topaz'],
      correctIndex: 1,
    },
    {
      prompt: 'Which is the innermost layer of the Earth?',
      options: ['Crust', 'Mantle', 'Outer core', 'Inner core'],
      correctIndex: 3,
    },
  ],
  'business-administration': [
    {
      prompt: 'In SWOT analysis, the letter "O" stands for:',
      options: ['Operations', 'Opportunities', 'Objectives', 'Organisation'],
      correctIndex: 1,
    },
    {
      prompt: 'Span of control refers to:',
      options: [
        'The number of subordinates reporting to a manager',
        'The total company revenue',
        'The length of a project timeline',
        'The number of products a firm sells',
      ],
      correctIndex: 0,
    },
  ],
  'public-administration': [
    {
      prompt: 'Who is credited with the ideal-type theory of bureaucracy?',
      options: ['Max Weber', 'Herbert Simon', 'Frederick Taylor', 'Henri Fayol'],
      correctIndex: 0,
    },
    {
      prompt: 'The POSDCORB framework was proposed by:',
      options: ['Luther Gulick', 'Woodrow Wilson', 'Elton Mayo', 'Chester Barnard'],
      correctIndex: 0,
    },
  ],
  'governance-public-policies': [
    {
      prompt: 'Under the 1973 Constitution, the Auditor-General of Pakistan is appointed by the:',
      options: ['President', 'Chief Justice', 'Prime Minister', 'Chairman Senate'],
      correctIndex: 0,
    },
    {
      prompt: 'Public policy evaluation primarily assesses:',
      options: [
        'Outcomes against stated objectives',
        'The number of meetings held',
        'The seniority of officials',
        'The length of policy documents',
      ],
      correctIndex: 0,
    },
  ],
  'town-planning': [
    {
      prompt: 'In urban planning, "zoning" refers to:',
      options: [
        'Regulating land use by designated areas',
        'Measuring traffic speed',
        'Designing building interiors',
        'Collecting municipal taxes',
      ],
      correctIndex: 0,
    },
    {
      prompt: 'Greenfield development means building on:',
      options: [
        'Previously undeveloped land',
        'Abandoned industrial sites',
        'Densely populated old cities',
        'Reclaimed water bodies',
      ],
      correctIndex: 0,
    },
  ],
  'history-pakistan-india': [
    {
      prompt: 'The Lahore Resolution was passed in which year?',
      options: ['1930', '1935', '1940', '1946'],
      correctIndex: 2,
    },
    {
      prompt: 'Who was the first Governor-General of Pakistan?',
      options: ['Liaquat Ali Khan', 'Muhammad Ali Jinnah', 'Khawaja Nazimuddin', 'Ghulam Muhammad'],
      correctIndex: 1,
    },
  ],
  'islamic-history': [
    {
      prompt: 'The capital of the Umayyad Caliphate was:',
      options: ['Baghdad', 'Damascus', 'Cairo', 'Medina'],
      correctIndex: 1,
    },
    {
      prompt: 'The Battle of Badr was fought in which Hijri year?',
      options: ['2 AH', '4 AH', '6 AH', '8 AH'],
      correctIndex: 0,
    },
  ],
  'british-history': [
    {
      prompt: 'The Bill of Rights 1689 limited the powers of:',
      options: ['The monarchy', 'Parliament', 'The judiciary', 'The Church'],
      correctIndex: 0,
    },
    {
      prompt: 'The Industrial Revolution first began in:',
      options: ['France', 'Germany', 'Britain', 'United States'],
      correctIndex: 2,
    },
  ],
  'european-history': [
    {
      prompt: 'The French Revolution began in which year?',
      options: ['1776', '1789', '1815', '1848'],
      correctIndex: 1,
    },
    {
      prompt: 'The Congress of Vienna was convened after the defeat of:',
      options: ['Louis XIV', 'Napoleon Bonaparte', 'Otto von Bismarck', 'Kaiser Wilhelm II'],
      correctIndex: 1,
    },
  ],
  'history-usa': [
    {
      prompt: 'The US Declaration of Independence was adopted in:',
      options: ['1776', '1783', '1787', '1791'],
      correctIndex: 0,
    },
    {
      prompt: 'Which amendment to the US Constitution abolished slavery?',
      options: ['10th', '13th', '15th', '19th'],
      correctIndex: 1,
    },
  ],
  'gender-studies': [
    {
      prompt: 'CEDAW was adopted by the UN General Assembly in:',
      options: ['1965', '1979', '1985', '1995'],
      correctIndex: 1,
    },
    {
      prompt: 'Gender mainstreaming means:',
      options: [
        'Integrating gender perspectives into all policies and programmes',
        'Appointing only women to public office',
        'Removing gender from all statistics',
        'Restricting women to specific sectors',
      ],
      correctIndex: 0,
    },
  ],
  'environmental-science': [
    {
      prompt: 'Which gas is the primary anthropogenic contributor to the enhanced greenhouse effect?',
      options: ['Oxygen', 'Carbon dioxide', 'Nitrogen', 'Argon'],
      correctIndex: 1,
    },
    {
      prompt: 'The Montreal Protocol aims to phase out:',
      options: [
        'Ozone-depleting substances',
        'Fossil fuel exports',
        'Plastic packaging',
        'Nuclear testing',
      ],
      correctIndex: 0,
    },
  ],
  'agriculture-forestry': [
    {
      prompt: 'Which crop occupies the largest cultivated area in Pakistan?',
      options: ['Rice', 'Wheat', 'Cotton', 'Sugarcane'],
      correctIndex: 1,
    },
    {
      prompt: 'Silviculture deals with:',
      options: [
        'Cultivation and management of trees and forests',
        'Breeding of livestock',
        'Soil chemistry only',
        'Fish farming',
      ],
      correctIndex: 0,
    },
  ],
  botany: [
    {
      prompt: 'In which organelle does photosynthesis occur?',
      options: ['Mitochondrion', 'Chloroplast', 'Ribosome', 'Nucleus'],
      correctIndex: 1,
    },
    {
      prompt: 'Xylem primarily transports:',
      options: ['Water and minerals', 'Sugars only', 'Hormones only', 'Proteins'],
      correctIndex: 0,
    },
  ],
  zoology: [
    {
      prompt: 'Which class of vertebrates is cold-blooded and typically covered with scales?',
      options: ['Mammalia', 'Aves', 'Reptilia', 'Amphibia'],
      correctIndex: 2,
    },
    {
      prompt: 'What is the functional unit of the kidney?',
      options: ['Neuron', 'Nephron', 'Alveolus', 'Villus'],
      correctIndex: 1,
    },
  ],
  'english-literature': [
    {
      prompt: 'Who wrote "Pride and Prejudice"?',
      options: ['Jane Austen', 'Emily Brontë', 'Charles Dickens', 'George Eliot'],
      correctIndex: 0,
    },
    {
      prompt: '"Ode to a Nightingale" was written by:',
      options: ['William Wordsworth', 'John Keats', 'Percy Bysshe Shelley', 'Lord Byron'],
      correctIndex: 1,
    },
  ],
  'urdu-literature': [
    {
      prompt: 'بانگِ درا کس شاعر کا مجموعہ ہے؟',
      options: ['علامہ اقبال', 'فیض احمد فیض', 'احمد ندیم قاسمی', 'میر تقی میر'],
      correctIndex: 0,
      isUrdu: true,
    },
    {
      prompt: 'آبِ حیات کس کی تصنیف ہے؟',
      options: ['محمد حسین آزاد', 'الطاف حسین حالی', 'مولوی عبدالحق', 'شبلی نعمانی'],
      correctIndex: 0,
      isUrdu: true,
    },
  ],
  law: [
    {
      prompt: 'The doctrine that courts follow previous decisions is called:',
      options: ['Stare decisis', 'Habeas corpus', 'Res judicata', 'Mens rea'],
      correctIndex: 0,
    },
    {
      prompt: 'Which court is the apex court of Pakistan?',
      options: ['High Court', 'Federal Shariat Court', 'Supreme Court', 'District Court'],
      correctIndex: 2,
    },
  ],
  'constitutional-law': [
    {
      prompt: 'Article 1 of the 1973 Constitution declares Pakistan as a:',
      options: ['Unitary state', 'Federal Republic', 'Confederation', 'Presidential republic'],
      correctIndex: 1,
    },
    {
      prompt: 'Which constitutional amendment devolved powers and omitted the Concurrent Legislative List?',
      options: ['17th Amendment', '18th Amendment', '20th Amendment', '21st Amendment'],
      correctIndex: 1,
    },
  ],
  'international-law': [
    {
      prompt: 'The Statute of the International Court of Justice is annexed to:',
      options: ['The UN Charter', 'The Geneva Conventions', 'The Vienna Convention', 'The Treaty of Paris'],
      correctIndex: 0,
    },
    {
      prompt: 'The principle "pacta sunt servanda" means:',
      options: [
        'Agreements must be kept',
        'Sovereigns are immune',
        'War is lawful',
        'Treaties expire automatically',
      ],
      correctIndex: 0,
    },
  ],
  'muslim-law': [
    {
      prompt: 'The primary sources of Islamic law are:',
      options: ['Qur\'an and Sunnah', 'Custom and royal decree', 'Equity and good conscience', 'Statute and precedent'],
      correctIndex: 0,
    },
    {
      prompt: 'Ijma refers to:',
      options: [
        'Consensus of jurists',
        'Analogical reasoning',
        'Personal opinion',
        'Customary practice',
      ],
      correctIndex: 0,
    },
  ],
  'mercantile-law': [
    {
      prompt: 'A valid contract under Pakistani law requires:',
      options: [
        'Offer, acceptance, and lawful consideration',
        'A written court order only',
        'Registration with the SECP only',
        'Two witnesses in all cases',
      ],
      correctIndex: 0,
    },
    {
      prompt: 'Which statute governs cheques, promissory notes, and bills of exchange in Pakistan?',
      options: [
        'Negotiable Instruments Act 1881',
        'Companies Act 2017',
        'Contract Act 1872',
        'Sale of Goods Act 1930',
      ],
      correctIndex: 0,
    },
  ],
  criminology: [
    {
      prompt: 'Cesare Lombroso is associated with which school of criminology?',
      options: ['Classical school', 'Positivist school', 'Critical school', 'Feminist school'],
      correctIndex: 1,
    },
    {
      prompt: 'The concept of "anomie" in criminology is associated with:',
      options: ['Émile Durkheim', 'Cesare Beccaria', 'Jeremy Bentham', 'Hans Eysenck'],
      correctIndex: 0,
    },
  ],
  philosophy: [
    {
      prompt: 'Who wrote "The Republic"?',
      options: ['Aristotle', 'Plato', 'Socrates', 'Epicurus'],
      correctIndex: 1,
    },
    {
      prompt: '"Cogito, ergo sum" was stated by:',
      options: ['René Descartes', 'Immanuel Kant', 'John Locke', 'David Hume'],
      correctIndex: 0,
    },
  ],
  journalism: [
    {
      prompt: 'In the inverted pyramid structure of news writing, what comes first?',
      options: [
        'The most important information (the lead)',
        'Detailed background',
        'The reporter\'s opinion',
        'The conclusion',
      ],
      correctIndex: 0,
    },
    {
      prompt: 'Freedom of the press in Pakistan is constitutionally protected under Article:',
      options: ['9', '19', '25', '34'],
      correctIndex: 1,
    },
  ],
  psychology: [
    {
      prompt: 'Which part of the brain regulates balance and coordination?',
      options: ['Cerebrum', 'Cerebellum', 'Medulla', 'Hypothalamus'],
      correctIndex: 1,
    },
    {
      prompt: 'Pavlov\'s classical conditioning experiments originally studied:',
      options: [
        'Conditioned reflexes in dogs',
        'Operant conditioning in rats',
        'Observational learning in children',
        'Cognitive maps in monkeys',
      ],
      correctIndex: 0,
    },
  ],
  geography: [
    {
      prompt: 'Which is the longest river in Pakistan?',
      options: ['Jhelum', 'Chenab', 'Indus', 'Ravi'],
      correctIndex: 2,
    },
    {
      prompt: 'K2 is located in which mountain range?',
      options: ['Himalayas', 'Karakoram', 'Hindu Kush', 'Sulaiman'],
      correctIndex: 1,
    },
  ],
  sociology: [
    {
      prompt: 'Who is considered the father of sociology?',
      options: ['Auguste Comte', 'Karl Marx', 'Max Weber', 'Émile Durkheim'],
      correctIndex: 0,
    },
    {
      prompt: 'The concept of "anomie" was central to the work of:',
      options: ['Émile Durkheim', 'Herbert Spencer', 'Talcott Parsons', 'Anthony Giddens'],
      correctIndex: 0,
    },
  ],
  anthropology: [
    {
      prompt: 'The in-depth study of a culture through participant observation is called:',
      options: ['Ethnography', 'Archaeology', 'Linguistics', 'Demography'],
      correctIndex: 0,
    },
    {
      prompt: 'Which subfield studies human evolution and fossils?',
      options: ['Cultural anthropology', 'Biological anthropology', 'Applied anthropology', 'Linguistic anthropology'],
      correctIndex: 1,
    },
  ],
  punjabi: [
    {
      prompt: 'The classic love story "Heer Ranjha" was written by:',
      options: ['Waris Shah', 'Baba Bulleh Shah', 'Shah Hussain', 'Sultan Bahu'],
      correctIndex: 0,
    },
    {
      prompt: 'Baba Bulleh Shah wrote primarily in which language?',
      options: ['Punjabi', 'Sindhi', 'Pashto', 'Balochi'],
      correctIndex: 0,
    },
  ],
  sindhi: [
    {
      prompt: 'The poetry collection of Shah Abdul Latif Bhittai is titled:',
      options: ['Shah Jo Risalo', 'Sassi Punnhun', 'Diwan-e-Latif', 'Gulshan-e-Sindh'],
      correctIndex: 0,
    },
    {
      prompt: 'Sindhi is written in which script?',
      options: ['Perso-Arabic', 'Devanagari', 'Gurmukhi', 'Latin'],
      correctIndex: 0,
    },
  ],
  pashto: [
    {
      prompt: 'Pashtunwali is best described as:',
      options: [
        'A traditional code of conduct and customary law',
        'A modern economic policy',
        'A school of poetry',
        'A dialect of Sindhi',
      ],
      correctIndex: 0,
    },
    {
      prompt: 'Khushal Khan Khattak is best known as:',
      options: [
        'A Pashto poet and tribal chief',
        'A Mughal emperor',
        'A Sindhi historian',
        'A Persian calligrapher',
      ],
      correctIndex: 0,
    },
  ],
  balochi: [
    {
      prompt: 'Which province is the largest in Pakistan by area?',
      options: ['Punjab', 'Sindh', 'Khyber Pakhtunkhwa', 'Balochistan'],
      correctIndex: 3,
    },
    {
      prompt: 'Which of the following is a famous Balochi folk tale?',
      options: ['Hani and Sheh Mureed', 'Heer Ranjha', 'Sohni Mahiwal', 'Adam Khan and Durkhanai'],
      correctIndex: 0,
    },
  ],
  persian: [
    {
      prompt: 'The Shahnameh was written by:',
      options: ['Ferdowsi', 'Rumi', 'Hafez', 'Saadi'],
      correctIndex: 0,
    },
    {
      prompt: 'Persian belongs to which language family?',
      options: ['Indo-European', 'Semitic', 'Dravidian', 'Turkic'],
      correctIndex: 0,
    },
  ],
  arabic: [
    {
      prompt: 'The Arabic word "Qalam" means:',
      options: ['Pen', 'Book', 'House', 'River'],
      correctIndex: 0,
    },
    {
      prompt: 'Classical Arabic is primarily known as the language of:',
      options: ['The Qur\'an', 'Persian poetry', 'Ottoman law', 'Greek philosophy'],
      correctIndex: 0,
    },
  ],
};

export function buildGrandTestSubjects(selectedOptionalIds = []) {
  const compulsory = COMPULSORY_SUBJECTS.map((s) => ({
    id: s.id,
    title: s.title,
    kind: 'compulsory',
  }));
  const optional = selectedOptionalIds
    .map(findOptionalSubjectById)
    .filter(Boolean)
    .map((s) => ({ id: s.id, title: s.title, kind: 'optional' }));
  return [...compulsory, ...optional];
}

export function allocateGrandTestCounts(
  subjects,
  rules = GRAND_TEST_RULES,
  weakSubjectIds = []
) {
  const total = rules.totalQuestions;
  if (subjects.length === 0) return {};
  if (total < subjects.length) {
    throw new Error(
      `Grand Test totalQuestions (${total}) must be at least the number of subjects (${subjects.length}).`
    );
  }

  const weakSet = new Set(weakSubjectIds);
  const weights = subjects.map((s) => {
    const weight = weakSet.has(s.id) ? rules.weakSubjectWeight : rules.normalSubjectWeight;
    return Math.max(0, Number(weight) || 0);
  });
  const weightSum = weights.reduce((a, b) => a + b, 0);

  const remaining = total - subjects.length;
  const exactShares =
    weightSum > 0
      ? weights.map((w) => (remaining * w) / weightSum)
      : weights.map(() => remaining / subjects.length);
  const extra = exactShares.map(Math.floor);
  const leftover = remaining - extra.reduce((a, b) => a + b, 0);

  const order = exactShares
    .map((share, index) => ({ index, fraction: share - Math.floor(share) }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index);

  for (let k = 0; k < leftover; k += 1) {
    extra[order[k % order.length].index] += 1;
  }

  const counts = {};
  subjects.forEach((subject, index) => {
    counts[subject.id] = 1 + extra[index];
  });
  return counts;
}

export function buildGrandTestExam({
  selectedOptionalIds = [],
  weakSubjectIds = [],
  rules = GRAND_TEST_RULES,
} = {}) {
  const validation = validateOptionalSelection(selectedOptionalIds);
  if (!validation.valid) {
    throw new Error(
      validation.errors[0] ||
        `Select optional subjects totaling exactly ${MAX_OPTIONAL_MARKS} marks before starting the Grand Test.`
    );
  }

  const subjects = buildGrandTestSubjects(selectedOptionalIds);
  const counts = allocateGrandTestCounts(subjects, rules, weakSubjectIds);
  const sections = subjects.map((s) => ({
    id: s.id,
    name: s.title,
    count: counts[s.id],
    kind: s.kind,
  }));

  const approvedBySubject = {};
  for (const mcq of getApprovedMcqs()) {
    const subjectId = ADMIN_MCQ_TO_GRAND_SUBJECT[mcq.subject];
    if (!subjectId) continue;
    if (!approvedBySubject[subjectId]) approvedBySubject[subjectId] = [];
    approvedBySubject[subjectId].push(mcq);
  }

  const questions = [];
  let number = 1;

  for (const subject of subjects) {
    const count = counts[subject.id];
    const seeds = GRAND_TEST_BANK[subject.id] || [];
    const approved = approvedBySubject[subject.id] || [];
    for (let i = 0; i < count; i += 1) {
      if (i < approved.length) {
        const mcq = approved[i];
        questions.push({
          id: `grand-admin-${mcq.id}`,
          number,
          sectionId: subject.id,
          sectionName: subject.title,
          subjectKind: subject.kind,
          isUrdu: false,
          prompt: mcq.prompt,
          options: mcq.options,
          correctIndex: mcq.correctIndex,
        });
      } else {
        const seedIdx = i - approved.length;
        const seed =
          seeds.length > 0
            ? seeds[seedIdx % seeds.length]
            : {
                prompt: `Which approach best reflects the CSS syllabus for ${subject.title}?`,
                options: [
                  'Core concepts applied to Pakistan-specific contexts',
                  'Rote memorisation without analysis',
                  'Unrelated general trivia',
                  'Skipping the prescribed syllabus',
                ],
                correctIndex: 0,
              };
        const isRepeated = seeds.length > 0 && seedIdx >= seeds.length;
        questions.push({
          id: `grand-q-${number}`,
          number,
          sectionId: subject.id,
          sectionName: subject.title,
          subjectKind: subject.kind,
          isUrdu: Boolean(seed.isUrdu),
          prompt: `${seed.prompt}${isRepeated ? ` (${number})` : ''}`,
          options: seed.options,
          correctIndex: seed.correctIndex,
        });
      }
      number += 1;
    }
  }

  const weakSet = new Set(weakSubjectIds);
  return {
    rules: { ...rules, sections },
    questions,
    meta: {
      compulsorySubjects: COMPULSORY_SUBJECTS.length,
      optionalSubjects: selectedOptionalIds.length,
      weakSubjectIds: subjects.filter((s) => weakSet.has(s.id)).map((s) => s.id),
    },
  };
}

export async function getGrandTestExam(options = {}) {
  return simulateRequest(() => buildGrandTestExam(options), {
    errorMessage: 'Could not build the Grand Test.',
  });
}

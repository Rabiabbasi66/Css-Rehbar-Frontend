import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookMarked,
  CheckSquare,
  ChevronDown,
  Compass,
  LogIn,
  Sparkles,
} from 'lucide-react';
import { HeroVisual } from '../components/three/HeroVisual';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import styles from './OverviewPage.module.css';

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Map your 1,200-mark syllabus',
    description:
      'Pick your 6 compulsory papers and 600 marks of optional subjects so every unit and reading list sits in one place.',
    tone: 'teal',
  },
  {
    step: '02',
    title: 'Drill MCQs and essay outlines',
    description:
      'Practice FPSC-style objective questions with instant explanations and break down past essay prompts into clear thesis pillars.',
    tone: 'marigold',
  },
  {
    step: '03',
    title: 'Stay current without noise',
    description:
      'Review structured Pakistan Affairs and Current Affairs briefings focused on governance, water security, and economic diplomacy.',
    tone: 'coral',
  },
];

const FAQ_ITEMS = [
  {
    id: 'faq-syllabus',
    question: 'Does CSS Rehbar follow the official FPSC CSS syllabus?',
    answer:
      'Yes. Compulsory papers (CE-01 through CE-06) and optional groups are structured around the FPSC written examination scheme, covering 600 compulsory marks and 600 optional marks.',
  },
  {
    id: 'faq-data',
    question: 'Where does the study content come from?',
    answer:
      'Curriculum subjects, topics, lessons, and quiz questions are loaded from the CSS Rehbar database, and your study plan, mistakes, and bookmarks are saved to your account. Past papers and current affairs briefings still use sample content in this stage and will be connected next.',
  },
  {
    id: 'faq-mobile',
    question: 'Can I study on my phone or a slower laptop?',
    answer:
      'Yes. CSS Rehbar is mobile-first with a bottom navigation bar on phones, and the 3D hero automatically switches to a lightweight static illustration on low-power devices, without WebGL, or when reduced motion is enabled.',
  },
  {
    id: 'faq-login',
    question: 'Do I need an account to use Prepare, Tests, and Ask AI?',
    answer:
      'Yes. Prepare, Tests (weekly MPT and Grand Test), and Ask AI / writing practice require a free account with a verified email so your study plan, mistakes, bookmarks, and progress sync to your account on any browser.',
  },
];

export function OverviewPage() {
  const [openFaqId, setOpenFaqId] = useState(FAQ_ITEMS[0].id);

  const toggleFaq = (id) => {
    setOpenFaqId((prev) => (prev === id ? null : id));
  };

  return (
    <div className="container">
      {/* HERO */}
      <section className={styles.hero} aria-labelledby="hero-heading">
        <div className={styles.heroContent}>
          <Badge tone="teal">FPSC CSS Exam Preparation</Badge>
          <h1 id="hero-heading" className={styles.heroTitle}>
            Master the 1,200-mark CSS syllabus with calm, structured daily progress.
          </h1>
          <p className={styles.heroSubtitle}>
            One focused workspace for Pakistan’s Central Superior Services aspirants—uniting
            compulsory &amp; optional syllabi, past-paper MCQ drills, and analytical essay outlines.
          </p>

          <div className={styles.heroActions}>
            <Button as={Link} to="/register" variant="primary" size="lg">
              Get started
              <ArrowRight size={18} aria-hidden="true" />
            </Button>
            <Button as={Link} to="/login" variant="secondary" size="lg">
              <LogIn size={18} aria-hidden="true" />
              Log in
            </Button>
          </div>
        </div>

        <div className={styles.heroVisualCol}>
          <HeroVisual />
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className={styles.section} aria-labelledby="how-heading">
        <div className={styles.sectionHeader}>
          <p className={styles.eyebrow}>How it works</p>
          <h2 id="how-heading" className={styles.sectionTitle}>
            Three steady steps from syllabus to exam hall
          </h2>
        </div>

        <ol className={styles.stepsList}>
          {HOW_IT_WORKS.map((item) => (
            <li key={item.step} className={styles.stepItem}>
              <span className={`${styles.stepNumber} ${styles[`step-${item.tone}`]}`}>
                {item.step}
              </span>
              <div className={styles.stepBody}>
                <h3 className={styles.stepTitle}>{item.title}</h3>
                <p className={styles.stepDesc}>{item.description}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* FEATURES */}
      <section className={styles.section} aria-labelledby="features-heading">
        <div className={styles.sectionHeader}>
          <p className={styles.eyebrow}>Features</p>
          <h2 id="features-heading" className={styles.sectionTitle}>
            Built for deep reading, recall, and essay structure
          </h2>
        </div>

        <div className={styles.bentoGrid}>
          <Card accent="teal" interactive className={styles.bentoPrimary}>
            <div>
              <div className={styles.moduleIcon}>
                <BookMarked size={20} aria-hidden="true" />
              </div>
              <h3 className={styles.moduleTitle}>Syllabus &amp; Subject Hub</h3>
              <p className={styles.moduleText}>
                Filter Compulsory (600 marks) and Optional (600 marks) papers, inspect unit-by-unit
                study hours, and keep standard FPSC reading lists organized.
              </p>
            </div>
            <Link to="/prepare" className={styles.moduleLink}>
              Explore Prepare <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </Card>

          <Card accent="marigold" interactive>
            <div className={styles.moduleIcon}>
              <CheckSquare size={20} aria-hidden="true" />
            </div>
            <h3 className={styles.moduleTitle}>MCQ Practice Drills</h3>
            <p className={styles.moduleText}>
              FPSC-style objective questions with instant rationale so you learn why each answer
              holds.
            </p>
            <Link to="/tests" className={styles.moduleLink}>
              Open Tests <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </Card>

          <Card accent="coral" interactive>
            <div className={styles.moduleIcon}>
              <Sparkles size={20} aria-hidden="true" />
            </div>
            <h3 className={styles.moduleTitle}>Ask AI &amp; Essay Lab</h3>
            <p className={styles.moduleText}>
              Deconstruct past essay prompts into clear thesis statements and balanced body pillars.
            </p>
            <Link to="/ask-ai" className={styles.moduleLink}>
              Open Ask AI <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </Card>

          <Card accent="teal" interactive className={styles.bentoWide}>
            <div className={styles.moduleIcon}>
              <Compass size={20} aria-hidden="true" />
            </div>
            <div>
              <h3 className={styles.moduleTitle}>Pakistan &amp; Current Affairs Briefings</h3>
              <p className={styles.moduleText}>
                Concise policy notes on fiscal reform, Indus Basin climate resilience, and regional
                connectivity—formatted for CSS answer writing.
              </p>
              <Link to="/prepare" className={styles.moduleLink}>
                Read Briefings <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          </Card>
        </div>
      </section>

      {/* FAQ */}
      <section className={styles.section} aria-labelledby="faq-heading">
        <div className={styles.sectionHeader}>
          <p className={styles.eyebrow}>FAQ</p>
          <h2 id="faq-heading" className={styles.sectionTitle}>
            Common questions from CSS aspirants
          </h2>
        </div>

        <div className={styles.faqList}>
          {FAQ_ITEMS.map((item) => {
            const isOpen = openFaqId === item.id;
            const panelId = `${item.id}-panel`;
            return (
              <div key={item.id} className={styles.faqItem}>
                <button
                  type="button"
                  className={styles.faqTrigger}
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => toggleFaq(item.id)}
                >
                  <span>{item.question}</span>
                  <ChevronDown
                    size={18}
                    aria-hidden="true"
                    className={`${styles.faqChevron} ${isOpen ? styles.faqChevronOpen : ''}`}
                  />
                </button>
                {isOpen && (
                  <div id={panelId} className={styles.faqPanel}>
                    <p>{item.answer}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

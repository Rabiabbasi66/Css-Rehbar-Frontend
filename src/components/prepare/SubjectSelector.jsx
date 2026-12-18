import { useState } from 'react';
import { ArrowRight, Check, Lock } from 'lucide-react';
import {
  COMPULSORY_SUBJECTS,
  MAX_COMPULSORY_MARKS,
  MAX_OPTIONAL_MARKS,
  OPTIONAL_GROUPS,
  calculateOptionalMarks,
  toggleOptionalSubject,
  validateOptionalSelection,
} from '../../config/fpscSubjects';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import styles from './SubjectSelector.module.css';

export function SubjectSelector({ initialSelectedIds = [], onSave, saving = false }) {
  const [selectedIds, setSelectedIds] = useState(initialSelectedIds);
  const [ruleNotice, setRuleNotice] = useState('');

  const optionalMarks = calculateOptionalMarks(selectedIds);
  const totalMarks = MAX_COMPULSORY_MARKS + optionalMarks;
  const remainingMarks = MAX_OPTIONAL_MARKS - optionalMarks;

  const handleSubjectClick = (subject) => {
    const result = toggleOptionalSubject(selectedIds, subject.id);
    setSelectedIds(result.selectedIds);
    setRuleNotice(result.notice);
  };

  const handleContinue = () => {
    const validation = validateOptionalSelection(selectedIds);
    if (!validation.valid) {
      setRuleNotice(validation.errors[0]);
      return;
    }
    onSave(selectedIds);
  };

  return (
    <div className={styles.container}>
      <div className={styles.topBar}>
        <div>
          <Badge tone="teal">Step 1 of 2 • FPSC Subject Rules</Badge>
          <h1 className={styles.title}>Choose your CSS subjects</h1>
          <p className={styles.subtitle}>
            Compulsory papers (600 marks) are preselected. Build exactly 600 marks from the Optional
            groups: Group I allows one 200-mark subject, Group II allows one 200-mark subject or up
            to two 100-mark subjects, and Groups III–VII allow one 100-mark subject each.
          </p>
        </div>

        <Card className={styles.summaryBox} accent="marigold">
          <div className={styles.marksRow}>
            <span>Compulsory</span>
            <strong>{MAX_COMPULSORY_MARKS}</strong>
          </div>
          <div className={styles.marksRow}>
            <span>Optional selected</span>
            <strong>
              {optionalMarks} / {MAX_OPTIONAL_MARKS}
            </strong>
          </div>
          <div className={`${styles.marksRow} ${styles.totalRow}`}>
            <span>Total Written</span>
            <strong>{totalMarks} / 1200</strong>
          </div>
        </Card>
      </div>

      {/* Compulsory Preselected */}
      <section aria-labelledby="compulsory-heading" className={styles.section}>
        <div className={styles.sectionHead}>
          <h2 id="compulsory-heading" className={styles.sectionTitle}>
            Compulsory Papers (Preselected • 600 Marks)
          </h2>
        </div>
        <div className={styles.compulsoryGrid}>
          {COMPULSORY_SUBJECTS.map((subj) => (
            <div key={subj.id} className={styles.compulsoryPill}>
              <Lock size={14} className={styles.lockIcon} aria-hidden="true" />
              <span className={styles.compCode}>{subj.code}</span>
              <span className={styles.compName}>{subj.title}</span>
              <span className={styles.compMarks}>{subj.marks}</span>
            </div>
          ))}
        </div>
      </section>

      {ruleNotice && (
        <div className={styles.ruleAlert} role="alert">
          {ruleNotice}
        </div>
      )}

      {/* Optional Groups */}
      <section aria-labelledby="optional-heading" className={styles.section}>
        <div className={styles.sectionHead}>
          <h2 id="optional-heading" className={styles.sectionTitle}>
            Optional Papers by FPSC Group
          </h2>
        </div>

        <div className={styles.groupsGrid}>
          {OPTIONAL_GROUPS.map((group) => (
            <Card key={group.id} className={styles.groupCard}>
              <div className={styles.groupHeader}>
                <h3 className={styles.groupName}>{group.name}</h3>
                <span className={styles.groupRule}>{group.ruleNote}</span>
              </div>
              <div className={styles.subjectList} role="group" aria-label={group.name}>
                {group.subjects.map((subject) => {
                  const isSelected = selectedIds.includes(subject.id);
                  return (
                    <button
                      key={subject.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => handleSubjectClick(subject)}
                      className={`${styles.subjectBtn} ${isSelected ? styles.subjectBtnActive : ''}`}
                    >
                      <span className={styles.subjectLeft}>
                        <span className={styles.checkCircle} aria-hidden="true">
                          {isSelected && <Check size={13} strokeWidth={2.8} />}
                        </span>
                        <span>{subject.title}</span>
                      </span>
                      <span className={styles.marksTag}>{subject.marks}</span>
                    </button>
                  );
                })}
              </div>
            </Card>
          ))}
        </div>
      </section>

      <div className={styles.actionsBar}>
        <p className={styles.actionsHint}>
          Selected optional marks: <strong>{optionalMarks}</strong> of {MAX_OPTIONAL_MARKS}
          {remainingMarks > 0
            ? ` — ${remainingMarks} more marks needed.`
            : remainingMarks < 0
              ? ` — ${Math.abs(remainingMarks)} marks over.`
              : ' — exact total reached.'}
        </p>
        <Button
          type="button"
          variant="primary"
          size="lg"
          onClick={handleContinue}
          disabled={saving}
        >
          {saving ? 'Saving subjects...' : 'Save & Continue'}
          <ArrowRight size={18} aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

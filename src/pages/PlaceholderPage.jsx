import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';

export function PlaceholderPage({ title, description, stepLabel }) {
  return (
    <div className="container">
      <Card accent="teal">
        <Badge tone="marigold">{stepLabel}</Badge>
        <h1 style={{ marginTop: 'var(--space-3)', marginBottom: 'var(--space-2)' }}>{title}</h1>
        <p style={{ color: 'var(--color-text-muted)', maxWidth: '58ch', marginBottom: 'var(--space-5)' }}>
          {description}
        </p>
        <Button as={Link} to="/" variant="secondary" size="sm">
          <ArrowLeft size={16} aria-hidden="true" />
          Back to Overview
        </Button>
      </Card>
    </div>
  );
}

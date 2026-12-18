import { Component, Suspense, lazy, useEffect, useState } from 'react';
import { BookStepsFallback } from './BookStepsFallback';
import styles from './HeroVisual.module.css';

const LazyBookStepsScene = lazy(() => import('./BookStepsScene'));

class SceneErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return <BookStepsFallback reasonLabel="Static preview (3D unavailable)" />;
    }
    return this.props.children;
  }
}

function hasWebGLSupport() {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl'))
    );
  } catch {
    return false;
  }
}

function isWeakDevice() {
  const lowCores =
    typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 2;
  const lowMemory =
    typeof navigator.deviceMemory === 'number' && navigator.deviceMemory <= 2;
  const saveData = Boolean(navigator.connection && navigator.connection.saveData);
  return lowCores || lowMemory || saveData;
}

export function HeroVisual() {
  const [fallbackReason, setFallbackReason] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    const evaluateEnvironment = () => {
      if (motionQuery.matches) {
        setFallbackReason('Static view (reduced motion enabled)');
      } else if (!hasWebGLSupport()) {
        setFallbackReason('Static view (WebGL unavailable)');
      } else if (isWeakDevice()) {
        setFallbackReason('Static view (lightweight mode)');
      } else {
        setFallbackReason(null);
      }
      setReady(true);
    };

    evaluateEnvironment();
    motionQuery.addEventListener('change', evaluateEnvironment);
    return () => motionQuery.removeEventListener('change', evaluateEnvironment);
  }, []);

  return (
    <div className={styles.stage}>
      {!ready ? (
        <BookStepsFallback />
      ) : fallbackReason ? (
        <BookStepsFallback reasonLabel={fallbackReason} />
      ) : (
        <SceneErrorBoundary>
          <Suspense fallback={<BookStepsFallback reasonLabel="Loading 3D view..." />}>
            <LazyBookStepsScene />
          </Suspense>
        </SceneErrorBoundary>
      )}
    </div>
  );
}

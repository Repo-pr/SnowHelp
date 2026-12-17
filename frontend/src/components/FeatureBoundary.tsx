import { Component, type ReactNode } from 'react';

/** Keeps a failing extra feature from taking the rest of SnowHelp down with it. */
export class FeatureBoundary extends Component<{ name: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(e: unknown) {
    console.error(`${this.props.name} failed`, e);
  }
  render() {
    if (this.state.failed) {
      return (
        <p className="card section small muted" role="status">
          {this.props.name} isn't working right now. The rest of SnowHelp still works.
        </p>
      );
    }
    return this.props.children;
  }
}

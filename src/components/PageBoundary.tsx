import { Component, type ReactNode } from 'react';
import { ErrorBox } from './ui';

/** A page that fails to load (for example after a new release) offers a reload, not a blank app. */
export default class PageBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <ErrorBox
        message="Deze pagina kon niet worden geladen."
        retry={() => window.location.reload()}
      />
    ) : (
      this.props.children
    );
  }
}

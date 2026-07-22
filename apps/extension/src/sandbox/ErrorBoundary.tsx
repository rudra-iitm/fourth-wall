import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
  onError: (message: string) => void;
}

interface State {
  error: Error | null;
  attempt: number;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, attempt: 0 };
  private autoRecovered = false;

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    this.props.onError(error.message);
    console.error("[Fourthwall] preview crashed:", error, info.componentStack);

    if (!this.autoRecovered) {
      this.autoRecovered = true;
      setTimeout(() => this.recover(), 400);
    }
  }

  private recover = (): void => {
    this.setState((s) => ({ error: null, attempt: s.attempt + 1 }));
  };

  render(): ReactNode {
    if (this.state.error) {
      return (
        <div className="crash" role="alert">
          <p className="crash-title">The preview hit a snag</p>
          <button type="button" className="crash-retry" onClick={this.recover}>
            Try again
          </button>
        </div>
      );
    }
    return <div key={this.state.attempt} className="boundary">{this.props.children}</div>;
  }
}

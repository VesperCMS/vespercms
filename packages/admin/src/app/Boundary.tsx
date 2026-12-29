import { Component, type ReactNode } from 'react';

/**
 * Keeps an error while drawing to the part of the studio it happened in.
 * Without one, React takes the whole page down (DECISIONS.md, "One failure
 * never blanks the studio"). React still reports the error in the console.
 */
export class Boundary extends Component<
  {
    /** What shows in its place. `again` draws the part afresh. */
    fallback: (again: () => void) => ReactNode;
    /** Another value draws the part afresh too: the studio went somewhere else. */
    place?: string;
    children: ReactNode;
  },
  { failed: boolean; place: string | undefined }
> {
  override state = { failed: false, place: this.props.place };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  static getDerivedStateFromProps(
    props: { place?: string },
    state: { failed: boolean; place: string | undefined },
  ) {
    return props.place === state.place ? null : { failed: false, place: props.place };
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return this.props.fallback(() => {
      this.setState({ failed: false });
    });
  }
}

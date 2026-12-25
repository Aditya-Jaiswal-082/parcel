// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { Component } from 'react';
import { useSite } from '../lib/site';
import { Button, Empty, Notice, Page } from './bits';

const HOW = import.meta.env.DEV
  ? 'The server is still running an older version. Stop it with Ctrl+C, then start it again with: npm run dev'
  : "We're updating the site. Some pages may not work for a few minutes.";

// Shown on every page while the website is newer than the server behind it
export function Outdated() {
  const { outdated } = useSite();
  return outdated ? <div className="wrap outdated"><Notice kind="warn" action={<Button kind="quiet" onClick={() => window.location.reload()}>Check again</Button>}>{HOW}</Notice></div> : null;
}

// If one page breaks, the menu and the rest of the site keep working
class Catch extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidUpdate(before) {
    if (this.state.failed && before.at !== this.props.at) this.setState({ failed: false });
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <Page title="This page didn't load">
        <Empty title={this.props.outdated ? 'The server needs an update' : 'Something went wrong here'} action={<Button onClick={() => window.location.reload()}>Reload the page</Button>}>
          {this.props.outdated ? HOW : 'Your data is safe. Reload the page, or use the menu to carry on.'}
        </Empty>
      </Page>
    );
  }
}
export function Safety({ at, children }) {
  const { outdated } = useSite();
  return <Catch at={at} outdated={outdated}>{children}</Catch>;
}

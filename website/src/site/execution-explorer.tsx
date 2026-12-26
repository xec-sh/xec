import React, { useState } from 'react';
import { useCopyToClipboard } from '@omnitron-dev/prism/core';
import { Tab, Box, Tabs, Link, Button } from '@omnitron-dev/prism/ui';

export interface Example {
  id: string;
  label: string;
  file: string;
  code: string;
  note: string;
  href: string;
  html: string;
}
export function ExecutionExplorer({ examples }: { examples: Example[] }) {
  const [selected, setSelected] = useState(0);
  const { copy, reset, state } = useCopyToClipboard();
  const current = examples[selected];
  return (
    <Box className="execution-explorer">
      <div className="explorer-bar">
        <span className="terminal-prompt" aria-hidden="true">
          ❯
        </span>
        <span>Execution examples</span>
        <span className="explorer-status">TYPESCRIPT</span>
      </div>
      <Tabs
        value={selected}
        onChange={(_event, value: number) => {
          setSelected(value);
          reset();
        }}
        variant="scrollable"
        scrollButtons="auto"
        aria-label="Execution examples"
      >
        {examples.map((example, index) => (
          <Tab
            key={example.id}
            id={`example-tab-${example.id}`}
            aria-controls={index === selected ? `example-panel-${example.id}` : undefined}
            label={example.label}
            value={index}
          />
        ))}
      </Tabs>
      <section
        id={`example-panel-${current.id}`}
        role="tabpanel"
        aria-labelledby={`example-tab-${current.id}`}
        tabIndex={0}
      >
        <div className="example-file">
          <span>{current.file}</span>
          <Button
            size="small"
            onClick={() => {
              void copy(current.code);
            }}
            aria-label="Copy example"
          >
            {state === 'success' ? 'Copied' : 'Copy'}
          </Button>
        </div>
        {/* This panel owns its copy button and feedback across tab changes. */}
        <div className="example-code" data-lumen-copy="false" dangerouslySetInnerHTML={{ __html: current.html }} />
        <div className="example-note">
          <p>{current.note}</p>
          <Link href={current.href}>Read the guide →</Link>
        </div>
        {state === 'success' && (
          <span className="visually-hidden" role="status">
            Example copied
          </span>
        )}
        {state === 'error' && <p role="alert">Clipboard unavailable. Select the example to copy it.</p>}
      </section>
    </Box>
  );
}

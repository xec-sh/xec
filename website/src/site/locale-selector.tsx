import React from 'react';
import { useMenu } from '@omnitron-dev/prism/components';
import { Menu, Button, MenuItem } from '@omnitron-dev/prism/ui';
import { CheckIcon, ChevronDownIcon } from '@omnitron-dev/prism/icons';
import { preventCurrentPageNavigation } from '@omnitron-dev/lumen-ui/layout';

import {
  LOCALE_INFO,
  SITE_STRINGS,
  localePageHref,
  type SiteLocale,
  localeSwitchHref,
  SUPPORTED_LOCALES,
} from './i18n.ts';

export interface LocaleSelectorProps {
  locale: SiteLocale;
  currentPath: string;
  disabled?: boolean;
}

export function LocaleSelector({ locale, currentPath, disabled = false }: LocaleSelectorProps) {
  const { open, handleOpen, handleClose, menuProps } = useMenu();
  const strings = SITE_STRINGS[locale];
  const currentCode = LOCALE_INFO[locale].shortLabel;

  return (
    <>
      <Button
        type="button"
        variant="outlined"
        color="inherit"
        size="small"
        disabled={disabled}
        aria-label={`${strings.localeAria}: ${currentCode}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={handleOpen}
        endIcon={<ChevronDownIcon fontSize="small" />}
        sx={{
          minWidth: 0,
          px: 1.1,
          py: 0.35,
          minHeight: 30,
          fontFamily: 'var(--xec-mono)',
          fontSize: '0.75rem',
          borderColor: 'var(--xec-border)',
          color: 'var(--xec-muted)',
        }}
      >
        {currentCode}
      </Button>
      <Menu
        {...menuProps}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{
          list: { 'aria-label': strings.localeAria },
          paper: {
            sx: {
              minWidth: 190,
              maxHeight: 'min(420px, 75dvh)',
              bgcolor: 'var(--xec-surface)',
              backgroundImage: 'none',
            },
          },
        }}
      >
        {SUPPORTED_LOCALES.map((loc) => {
          const info = LOCALE_INFO[loc];
          const current = locale === loc;
          const href = localePageHref(currentPath, loc);
          return (
            <MenuItem
              key={loc}
              component="a"
              href={current ? href : localeSwitchHref(href)}
              lang={loc}
              hrefLang={info.hrefLang}
              selected={current}
              aria-current={current ? 'page' : undefined}
              onClick={(event) => {
                if (current) preventCurrentPageNavigation(event, { trailingSlash: 'ignore' });
                handleClose();
              }}
            >
              {info.nativeName} ({info.shortLabel})
              {current && <CheckIcon fontSize="small" sx={{ ml: 'auto' }} />}
            </MenuItem>
          );
        })}
      </Menu>
    </>
  );
}

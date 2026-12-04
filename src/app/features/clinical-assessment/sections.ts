/**
 * The Home cards that open a beneficiary list. Every section shows the same list, detail and
 * assessment screens; they differ only in which beneficiaries the server lists (`aiInvalidCxr`) and where they live in the URL.
 */
export type Section = 'all' | 'cxr';

export interface SectionDef {
  /** Base URL; the detail page is `${path}/:id`. */
  path: string;
  title: string;
  description: string;
  /** Sent as `aiInvalidCxr` to the list API: it splits the cards (false = Clinical Assessment, true = CXR). */
  aiInvalidCxr: boolean;
}

export const SECTIONS: Record<Section, SectionDef> = {
  all: {
    path: '/clinical-assessment',
    title: 'Clinical Assessment',
    description:
      'Beneficiaries referred for clinical assessment & diagnosis in your mapped location.',
    aiInvalidCxr: false,
  },
  cxr: {
    path: '/cxr-assessment',
    title: 'CXR Assessment',
    description: 'Beneficiaries whose chest X-ray (CXR) image is available for review.',
    aiInvalidCxr: true,
  },
};

export const sectionOf = (value: string | undefined): Section => (value === 'cxr' ? 'cxr' : 'all');

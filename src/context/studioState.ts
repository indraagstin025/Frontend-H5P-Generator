import { createContext, useContext } from 'react';
import type { ProjectStore } from '../features/studio/hooks/useProject';
import type { useProjectStore } from '../features/projects/hooks/useProjectStore';
import type { Project } from '../features/studio/constants/h5pModel';

interface StudioContextValue {
  store: ReturnType<typeof useProjectStore>;
  state: ProjectStore['state'];
  actions: ProjectStore['actions'];
  currentId: string | null;
  savedLabel: string;
  openProject: (project: Project, from: string, opts?: { step?: number; saved?: boolean }) => void;
  adoptProject: (project: Project, opts?: { saved?: boolean }) => void;
  saveDraft: () => Promise<boolean>;
}

export const StudioContext = createContext<StudioContextValue | null>(null);

export function useStudio(): StudioContextValue {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error('useStudio harus dipakai di dalam StudioProvider.');
  return ctx;
}

import * as React from 'react';
import type { ProjectDocument } from '@/domain/project';
import { useProjectRepository } from '@/app/services';

export interface ProjectsState {
  status: 'loading' | 'ready' | 'error';
  projects: ProjectDocument[];
  error: string | null;
}

/**
 * Loads the project list once and exposes an explicit refresh. Mutations live
 * in the calling feature and call `refresh` afterwards, keeping the data flow
 * one-directional.
 */
export function useProjects() {
  const repository = useProjectRepository();
  const [state, setState] = React.useState<ProjectsState>({ status: 'loading', projects: [], error: null });
  const mounted = React.useRef(true);

  React.useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const refresh = React.useCallback(async () => {
    try {
      const projects = await repository.list();
      if (!mounted.current) return;
      setState({ status: 'ready', projects, error: null });
    } catch (error) {
      if (!mounted.current) return;
      setState({
        status: 'error',
        projects: [],
        error: error instanceof Error ? error.message : 'Projects could not be loaded.',
      });
    }
  }, [repository]);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);

  return { ...state, refresh, repository };
}

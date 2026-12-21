import * as React from 'react';
import { ProjectRepository } from '@/data/projectRepository';
import { catalogueDefaults } from '@/features/registry';

const repository = new ProjectRepository({ defaults: catalogueDefaults() });

const ServicesContext = React.createContext<{ repository: ProjectRepository } | null>(null);

export function ServicesProvider({ children }: { children: React.ReactNode }) {
  const value = React.useMemo(() => ({ repository }), []);
  return <ServicesContext.Provider value={value}>{children}</ServicesContext.Provider>;
}

export function useProjectRepository(): ProjectRepository {
  const context = React.useContext(ServicesContext);
  if (!context) throw new Error('useProjectRepository must be used inside <ServicesProvider>');
  return context.repository;
}

/** Test-only escape hatch so unit tests can supply an isolated repository. */
export function ServicesProviderForTest({
  children,
  projectRepository,
}: {
  children: React.ReactNode;
  projectRepository: ProjectRepository;
}) {
  const value = React.useMemo(() => ({ repository: projectRepository }), [projectRepository]);
  return <ServicesContext.Provider value={value}>{children}</ServicesContext.Provider>;
}

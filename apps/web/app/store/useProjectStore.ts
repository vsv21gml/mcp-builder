"use client";

import { Project, ProjectCodeFile } from "@mcp-builder/contracts";
import { create } from "zustand";

interface ProjectState {
  selected?: Project;
  files: ProjectCodeFile[];
  setSelected: (project?: Project) => void;
  setFiles: (files: ProjectCodeFile[]) => void;
  updateFile: (path: string, content: string) => void;
}

export const useProjectStore = create<ProjectState>((set) => ({
  selected: undefined,
  files: [],
  setSelected: (project) => set({ selected: project }),
  setFiles: (files) => set({ files }),
  updateFile: (path, content) =>
    set((state) => ({
      files: state.files.map((f) => (f.path === path ? { ...f, content } : f))
    }))
}));

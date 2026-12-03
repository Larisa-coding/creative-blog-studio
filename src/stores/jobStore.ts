import { tr } from '@/i18n/locale'
import { create } from 'zustand'

type JobState = {
  running: boolean
  progress: number
  label: string
  error: string | null
  cancel: (() => void) | null
  updateReady: boolean
  applyUpdate: (() => void) | null
  start: (label: string, cancel: () => void) => void
  setProgress: (progress: number, label: string) => void
  fail: (error: string) => void
  finish: () => void
  setUpdate: (apply: () => void) => void
}

export const useJobStore = create<JobState>((set) => ({
  running: false,
  progress: 0,
  label: '',
  error: null,
  cancel: null,
  updateReady: false,
  applyUpdate: null,
  start: (label, cancel) => set({ running: true, progress: 0, label, error: null, cancel }),
  setProgress: (progress, label) => set({ progress, label }),
  fail: (error) => set({ running: false, error, cancel: null }),
  finish: () => set({ running: false, progress: 1, label: tr('Готово', 'Done'), cancel: null }),
  setUpdate: (apply) => set({ updateReady: true, applyUpdate: apply }),
}))

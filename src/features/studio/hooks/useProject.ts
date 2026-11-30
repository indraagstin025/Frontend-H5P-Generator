/**
 * State satu proyek: slide (FR-04), elemen, dan pengaturan cerita (FR-05/06/07).
 */
import { useCallback, useMemo, useState } from 'react';
import {
  chapterForOrder,
  createElement,
  createProject,
  createSlide,
  toneForOrder,
} from '../constants/h5pModel';
import type {
  AspectRatio,
  ElementKind,
  Project,
  ProjectSettings,
  Slide,
  SlideElement,
} from '../constants/h5pModel';

function touch(project: Project): Project {
  return { ...project, updatedAt: new Date().toISOString() };
}

function renumber(slides: Slide[]): Slide[] {
  return slides.map((s, idx) => ({
    ...s,
    order: idx + 1,
    chapter: s.chapter.startsWith('Bab ') ? chapterForOrder(idx + 1) : s.chapter,
  }));
}

function syncGoToTargets(prevSlides: Slide[], nextSlides: Slide[]): Slide[] {
  const oldOrderToId = new Map<number, string>();
  for (const s of prevSlides) {
    oldOrderToId.set(s.order, s.id);
  }

  const idToNewOrder = new Map<string, number>();
  for (const s of nextSlides) {
    idToNewOrder.set(s.id, s.order);
  }

  return nextSlides.map((slide) => {
    let changed = false;
    const elements = slide.elements.map((el) => {
      if (el.kind !== 'goToSlide' || el.targetType !== 'specified') {
        return el;
      }
      const targetId = oldOrderToId.get(el.targetSlide);
      let newTarget = targetId ? idToNewOrder.get(targetId) : undefined;

      // Jika slide tujuan dihapus, arahkan ke slide valid terdekat
      if (newTarget === undefined) {
        newTarget = Math.max(1, Math.min(el.targetSlide, nextSlides.length));
      }

      if (newTarget !== el.targetSlide) {
        changed = true;
        return { ...el, targetSlide: newTarget };
      }
      return el;
    });

    return changed ? { ...slide, elements } : slide;
  });
}

export function useProject(initial: Project | null, aspectFallback: AspectRatio = '16:9') {
  const [history, setHistory] = useState(() => ({
    present: initial ?? createProject('Modul baru', aspectFallback, null),
    past: [] as Project[], future: [] as Project[], key: '', time: 0,
  }));
  const project = history.present;
  const setProject = useCallback((update: Project | ((previous: Project) => Project)) => {
    const time = Date.now();
    setHistory((previous) => {
      const next = typeof update === 'function' ? update(previous.present) : update;
      if (next === previous.present) return previous;
      const before = previous.present.slides.flatMap((slide) => slide.elements);
      const after = next.slides.flatMap((slide) => slide.elements);
      const sameStructure = previous.present.slides.map((slide) => slide.id).join() === next.slides.map((slide) => slide.id).join()
        && before.map((element) => element.id).join() === after.map((element) => element.id).join();
      const changed = after.filter((element, index) => element !== before[index]);
      const key = sameStructure && changed.length === 1 ? changed[0].id : '';
      const grouped = key && key === previous.key && time - previous.time < 500 && previous.future.length === 0;
      return { present: next, past: grouped ? previous.past : [...previous.past, previous.present].slice(-100), future: [], key, time };
    });
  }, []);
  const [activeSlideId, setActiveSlideId] = useState<string | null>(() => initial?.slides[0]?.id ?? null);
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);

  const slides = project.slides;
  const activeSlide: Slide | null = useMemo(
    () => slides.find((s) => s.id === activeSlideId) ?? slides[0] ?? null,
    [slides, activeSlideId],
  );
  const selectedElement: SlideElement | null = useMemo(
    () => activeSlide?.elements.find((e) => e.id === selectedElementId) ?? null,
    [activeSlide, selectedElementId],
  );

  const replaceProject = useCallback((next: Project) => {
    setHistory({ present: next, past: [], future: [], key: '', time: 0 });
    setActiveSlideId(next.slides[0]?.id ?? null);
    setSelectedElementId(null);
  }, []);

  const undo = useCallback(() => {
    setHistory((previous) => {
      const present = previous.past.at(-1);
      return present ? { present: touch(present), past: previous.past.slice(0, -1), future: [previous.present, ...previous.future], key: '', time: 0 } : previous;
    });
    setSelectedElementId(null);
  }, []);

  const redo = useCallback(() => {
    setHistory((previous) => {
      const present = previous.future[0];
      return present ? { present: touch(present), past: [...previous.past, previous.present], future: previous.future.slice(1), key: '', time: 0 } : previous;
    });
    setSelectedElementId(null);
  }, []);

  const updateSettings = useCallback((patch: Partial<ProjectSettings>) => {
    setProject((p) => touch({ ...p, settings: { ...p.settings, ...patch } }));
  }, [setProject]);

  const setTitle = useCallback((title: string) => {
    setProject((p) => touch({ ...p, title, settings: { ...p.settings, projectTitle: title } }));
  }, [setProject]);

  const setSlides = useCallback(
    (next: Slide[], keepSelection = true) => {
      setProject((p) => touch({ ...p, slides: next }));
      if (!keepSelection) {
        setActiveSlideId(next[0]?.id ?? null);
        setSelectedElementId(null);
      } else if (activeSlideId && !next.some((s) => s.id === activeSlideId)) {
        setActiveSlideId(next[0]?.id ?? null);
        setSelectedElementId(null);
      }
    },
    [activeSlideId, setProject],
  );

  const addSlide = useCallback(() => {
    const order = slides.length + 1;
    const slide = createSlide(order, 'Slide baru', project.settings.aspect);
    slide.chapter = '';
    slide.keywords = [];
    setSlides([...slides, slide]);
    setActiveSlideId(slide.id);
    setSelectedElementId(null);
  }, [slides, project.settings.aspect, setSlides]);

  const duplicateSlide = useCallback(
    (id: string) => {
      const idx = slides.findIndex((s) => s.id === id);
      if (idx < 0) return;
      const src = slides[idx];
      const copy: Slide = {
        ...src,
        id: `${src.id}-copy-${Date.now().toString(36)}`,
        title: `${src.title} (salinan)`,
        keywords: src.keywords.map((k) => ({ main: `${k.main} (salinan)`, subs: [...k.subs] })),
        elements: src.elements.map((e) => ({ ...e, id: `${e.id}-copy` }) as SlideElement),
      };
      const next = [...slides.slice(0, idx + 1), copy, ...slides.slice(idx + 1)];
      const renumbered = renumber(next);
      setSlides(syncGoToTargets(slides, renumbered));
      setActiveSlideId(copy.id);
    },
    [slides, setSlides],
  );

  const deleteSlide = useCallback(
    (id: string) => {
      if (slides.length <= 1) return;
      const filtered = slides.filter((s) => s.id !== id);
      const renumbered = renumber(filtered);
      setSlides(syncGoToTargets(slides, renumbered));
    },
    [slides, setSlides],
  );

  const moveSlide = useCallback(
    (id: string, dir: -1 | 1) => {
      const idx = slides.findIndex((s) => s.id === id);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= slides.length) return;
      const next = [...slides];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      const renumbered = renumber(next);
      setSlides(syncGoToTargets(slides, renumbered));
    },
    [slides, setSlides],
  );

  const reorderSlide = useCallback(
    (id: string, toIndex: number) => {
      const idx = slides.findIndex((s) => s.id === id);
      const target = Math.min(slides.length - 1, Math.max(0, toIndex));
      if (idx < 0 || idx === target) return;
      const next = [...slides];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      const renumbered = renumber(next);
      setSlides(syncGoToTargets(slides, renumbered));
    },
    [slides, setSlides],
  );

  const updateSlide = useCallback(
    (id: string, patch: Partial<Slide>) => {
      setSlides(slides.map((s) => (s.id === id ? { ...s, ...patch } : s)));
    },
    [slides, setSlides],
  );

  const updateKeywordMain = useCallback(
    (slideId: string, main: string) => {
      setSlides(
        slides.map((s) =>
          s.id === slideId
            ? {
                ...s,
                title: main.trim() || s.title,
                keywords: [{ main: main.trim() || s.title, subs: s.keywords[0]?.subs ?? [] }],
              }
            : s,
        ),
      );
    },
    [slides, setSlides],
  );

  const addElement = useCallback(
    (kind: ElementKind, patch?: Partial<SlideElement>) => {
      if (!activeSlide) return;
      const el = { ...createElement(kind, slides.length), ...patch } as SlideElement;
      // Elemen baru terpilih agar langsung bisa diedit di inspektor
      updateSlide(activeSlide.id, { elements: [...activeSlide.elements, el] });
      setSelectedElementId(el.id);
    },
    [activeSlide, slides.length, updateSlide],
  );

  const updateElement = useCallback(
    (elementId: string, patch: Partial<SlideElement>) => {
      if (!activeSlide) return;
      updateSlide(
        activeSlide.id,
        {
          elements: activeSlide.elements.map((e) =>
            e.id === elementId ? ({ ...e, ...patch } as SlideElement) : e,
          ),
        },
      );
    },
    [activeSlide, updateSlide],
  );

  const deleteElement = useCallback(
    (elementId: string) => {
      if (!activeSlide) return;
      updateSlide(
        activeSlide.id,
        { elements: activeSlide.elements.filter((e) => e.id !== elementId) },
      );
      if (selectedElementId === elementId) setSelectedElementId(null);
    },
    [activeSlide, selectedElementId, updateSlide],
  );

  const retoneProject = useCallback(() => {
    setSlides(slides.map((s) => ({ ...s, tone: toneForOrder(s.order) })));
  }, [slides, setSlides]);

  return {
    state: { project, slides, activeSlide, activeSlideId, selectedElement, selectedElementId, canUndo: history.past.length > 0, canRedo: history.future.length > 0 },
    actions: {
      undo,
      redo,
      replaceProject,
      setTitle,
      updateSettings,
      setSlides,
      addSlide,
      duplicateSlide,
      deleteSlide,
      moveSlide,
      reorderSlide,
      updateSlide,
      updateKeywordMain,
      setActiveSlideId,
      setSelectedElementId,
      addElement,
      updateElement,
      deleteElement,
      retoneProject,
    },
  };
}

export type ProjectStore = ReturnType<typeof useProject>;

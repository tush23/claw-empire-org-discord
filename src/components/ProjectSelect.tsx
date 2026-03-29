import { useEffect, useState, useRef, useCallback } from "react";
import type { Project } from "../types";
import { getProjects, toggleProjectFavorite } from "../api/organization-projects";
import { useI18n } from "../i18n";

interface ProjectSelectProps {
    value: string;
    onChange: (projectId: string) => void;
    placeholder?: string;
    className?: string;
}

function smartSort(projects: Project[]): Project[] {
    return [...projects].sort((a, b) => {
        // Favorites first
        const favA = a.is_favorite ?? 0;
        const favB = b.is_favorite ?? 0;
        if (favB !== favA) return favB - favA;
        // Then by last_used_at descending
        const usedA = a.last_used_at ?? 0;
        const usedB = b.last_used_at ?? 0;
        if (usedB !== usedA) return usedB - usedA;
        // Fallback alphabetical
        return a.name.localeCompare(b.name);
    });
}

export default function ProjectSelect({ value, onChange, placeholder, className = "" }: ProjectSelectProps) {
    const { t } = useI18n();
    const [projects, setProjects] = useState<Project[]>([]);
    const [loading, setLoading] = useState(false);
    const [open, setOpen] = useState(false);
    const wrapperRef = useRef<HTMLDivElement>(null);

    const loadProjects = useCallback(() => {
        setLoading(true);
        getProjects({ page: 1, page_size: 100 })
            .then((res) => setProjects(smartSort(res.projects)))
            .catch((err) => console.error("Failed to load projects for Select:", err))
            .finally(() => setLoading(false));
    }, []);

    useEffect(() => {
        loadProjects();
    }, [loadProjects]);

    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
                setOpen(false);
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const handleToggleFavorite = useCallback(
        async (e: React.MouseEvent, project: Project) => {
            e.stopPropagation();
            const newFav = (project.is_favorite ?? 0) === 1 ? 0 : 1;
            // Optimistic update
            setProjects((prev) =>
                smartSort(prev.map((p) => (p.id === project.id ? { ...p, is_favorite: newFav } : p))),
            );
            try {
                await toggleProjectFavorite(project.id, newFav === 1);
            } catch {
                // Revert on failure
                loadProjects();
            }
        },
        [loadProjects],
    );

    const selectedProject = projects.find((p) => p.id === value);
    const defaultPlaceholder = t({
        ko: "프로젝트 미지정",
        en: "No Project Assigned",
        ja: "プロジェクト未指定",
        zh: "未指定项目",
    });
    const displayLabel = selectedProject ? selectedProject.name : placeholder || defaultPlaceholder;

    const favorites = projects.filter((p) => (p.is_favorite ?? 0) === 1);
    const recents = projects
        .filter((p) => (p.is_favorite ?? 0) === 0 && p.last_used_at)
        .slice(0, 5);
    const rest = projects.filter(
        (p) => (p.is_favorite ?? 0) === 0 && !recents.some((r) => r.id === p.id),
    );

    const renderProjectRow = (p: Project) => (
        <div key={p.id} className="flex items-center group">
            <button
                type="button"
                onClick={() => {
                    onChange(p.id);
                    setOpen(false);
                }}
                className={`flex-1 min-w-0 px-3 py-1.5 text-left transition hover:bg-muted ${
                    value === p.id ? "bg-muted" : ""
                }`}
            >
                <div className="flex items-center gap-1.5 min-w-0">
                    {p.icon && <span className="text-xs flex-shrink-0">{p.icon}</span>}
                    {p.color && (
                        <span
                            className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                            style={{ backgroundColor: p.color }}
                        />
                    )}
                    <span className="truncate text-xs font-medium text-foreground">{p.name}</span>
                    {p.status && p.status !== "active" && (
                        <span className="text-[9px] px-1 rounded bg-muted text-muted-foreground flex-shrink-0">
                            {p.status}
                        </span>
                    )}
                </div>
                <div className="truncate text-[10px] text-muted-foreground pl-0">{p.project_path}</div>
            </button>
            <button
                type="button"
                onClick={(e) => handleToggleFavorite(e, p)}
                className="px-2 py-1.5 text-sm opacity-0 group-hover:opacity-100 transition-opacity hover:bg-muted flex-shrink-0"
                title={
                    (p.is_favorite ?? 0) === 1
                        ? t({ ko: "즐겨찾기 해제", en: "Unstar", ja: "スターを解除", zh: "取消收藏" })
                        : t({ ko: "즐겨찾기", en: "Star", ja: "スター", zh: "收藏" })
                }
            >
                {(p.is_favorite ?? 0) === 1 ? "⭐" : "☆"}
            </button>
        </div>
    );

    const SectionLabel = ({ label }: { label: string }) => (
        <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground bg-background">
            {label}
        </div>
    );

    return (
        <div className={`relative ${className}`} ref={wrapperRef}>
            <button
                type="button"
                onClick={() => setOpen(!open)}
                className="flex w-full items-center justify-between rounded-lg border border-border bg-muted px-3 py-1.5 text-left text-xs text-foreground transition hover:bg-muted"
            >
                <div className="flex flex-col overflow-hidden">
                    <div className="flex items-center gap-1.5 min-w-0">
                        {selectedProject?.icon && (
                            <span className="text-xs flex-shrink-0">{selectedProject.icon}</span>
                        )}
                        <span className="truncate font-medium">{displayLabel}</span>
                        {selectedProject?.is_favorite === 1 && (
                            <span className="text-[10px] flex-shrink-0">⭐</span>
                        )}
                    </div>
                    {selectedProject && (
                        <span className="truncate text-[10px] text-muted-foreground">
                            {selectedProject.project_path}
                        </span>
                    )}
                </div>
                <span className="ml-2 text-[10px] text-muted-foreground">▼</span>
            </button>

            {open && (
                <div className="absolute z-50 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-border bg-card py-1 shadow-xl">
                    <button
                        type="button"
                        onClick={() => {
                            onChange("");
                            setOpen(false);
                        }}
                        className="w-full px-3 py-1.5 text-left text-xs text-muted-foreground transition hover:bg-muted"
                    >
                        {t({
                            ko: "-- 프로젝트 해제 --",
                            en: "-- Remove Project --",
                            ja: "-- プロジェクト解除 --",
                            zh: "-- 移除项目 --",
                        })}
                    </button>

                    {loading && (
                        <div className="px-3 py-1.5 text-xs text-muted-foreground">
                            {t({ ko: "불러오는 중...", en: "Loading...", ja: "読み込み中...", zh: "加载中..." })}
                        </div>
                    )}

                    {!loading && favorites.length > 0 && (
                        <>
                            <SectionLabel label={t({ ko: "즐겨찾기", en: "Favorites", ja: "お気に入り", zh: "收藏" })} />
                            {favorites.map(renderProjectRow)}
                        </>
                    )}

                    {!loading && recents.length > 0 && (
                        <>
                            <SectionLabel label={t({ ko: "최근 사용", en: "Recent", ja: "最近使用", zh: "最近使用" })} />
                            {recents.map(renderProjectRow)}
                        </>
                    )}

                    {!loading && rest.length > 0 && (
                        <>
                            {(favorites.length > 0 || recents.length > 0) && (
                                <SectionLabel label={t({ ko: "전체", en: "All Projects", ja: "すべて", zh: "所有项目" })} />
                            )}
                            {rest.map(renderProjectRow)}
                        </>
                    )}
                </div>
            )}
        </div>
    );
}

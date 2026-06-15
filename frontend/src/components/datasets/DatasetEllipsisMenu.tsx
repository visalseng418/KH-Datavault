import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { MoreHorizontal, Bookmark, Download, Pencil, ArchiveRestore, Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { useBookmark } from '@/hooks/useBookmark';
import { datasetsApi } from '@/api/datasets';
import { darkToast } from '@/components/ui/dark-toast';

interface Props {
  datasetId: string;
  datasetSlug?: string;
  hasBookmarked: boolean;
  isPublic?: boolean;
  onVisibilityChange?: (isPublic: boolean) => void;
  onVisibilitySuccess?: () => void;
  onRemoveBookmark?: () => void;
  onUnarchive?: () => void;
  align?: 'start' | 'end';
  showEdit?: boolean;
  showArchived?: boolean;
}

export function DatasetEllipsisMenu({
  datasetId,
  datasetSlug,
  hasBookmarked,
  isPublic,
  onVisibilityChange,
  onVisibilitySuccess,
  onRemoveBookmark,
  onUnarchive,
  align = 'start',
  showEdit = false,
  showArchived = false,
}: Props) {
  const navigate = useNavigate();
  const { bookmarked, toggleBookmark } = useBookmark(datasetId, hasBookmarked);
  const [open, setOpen] = useState(false);
  const [confirmPrivate, setConfirmPrivate] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isUnarchiving, setIsUnarchiving] = useState(false);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (confirmPrivate) {
      cancelBtnRef.current?.focus();
    }
  }, [confirmPrivate]);

  const closeMenu = () => setOpen(false);

  const handleOpenChange = (o: boolean) => {
    setOpen(o);
    if (!o) setConfirmPrivate(false);
  };

  const handleUnarchive = async () => {
    if (isUnarchiving) return;
    setIsUnarchiving(true);
    closeMenu();
    try {
      await datasetsApi.unarchive(datasetId);
      onUnarchive?.();
      darkToast('Unarchived');
    } catch {
      toast.error('Failed to unarchive. Please try again.');
    } finally {
      setIsUnarchiving(false);
    }
  };

  const handleBookmarkClick = () => {
    if (bookmarked) onRemoveBookmark?.();
    toggleBookmark();
    closeMenu();
  };

  const handleDownload = async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    closeMenu();
    try {
      const { url, fileName } = await datasetsApi.download(datasetId);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch {
      toast.error('Download failed. Please try again.');
    } finally {
      setIsDownloading(false);
    }
  };

  const handleMakePublic = async () => {
    const original = isPublic;
    closeMenu();
    onVisibilityChange?.(true);
    try {
      await datasetsApi.update(datasetId, { isPublic: true });
      darkToast('Dataset is now public', { icon: <span style={{ display: 'flex', alignItems: 'center' }}><Eye className="size-4" /></span> });
      onVisibilitySuccess?.();
    } catch {
      onVisibilityChange?.(original ?? true);
      darkToast('Failed to update visibility. Please try again.', { error: true });
    }
  };

  const handleMakePrivateConfirm = async () => {
    const original = isPublic;
    setConfirmPrivate(false);
    closeMenu();
    onVisibilityChange?.(false);
    try {
      await datasetsApi.update(datasetId, { isPublic: false });
      darkToast('Dataset is now private', { icon: <span style={{ display: 'flex', alignItems: 'center' }}><EyeOff className="size-4" /></span> });
      onVisibilitySuccess?.();
    } catch {
      onVisibilityChange?.(original ?? false);
      darkToast('Failed to update visibility. Please try again.', { error: true });
    }
  };

  const showVisibilityToggle = showEdit && !showArchived && isPublic !== undefined;

  return (
    <div onClick={(e) => e.stopPropagation()}>
      <DropdownMenu open={open} onOpenChange={handleOpenChange}>
        <DropdownMenuTrigger className="flex items-center justify-center rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <MoreHorizontal className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align={align} className="w-52 rounded-xl p-2 shadow-lg">

          {/* Inline confirmation for Make Private */}
          {confirmPrivate ? (
            <div className="px-2 py-1.5">
              <p className="mb-3 text-sm text-foreground">Hide this dataset from browse?</p>
              <div className="flex gap-2">
                <Button
                  ref={cancelBtnRef}
                  size="sm"
                  variant="outline"
                  className="h-8 flex-1 text-xs"
                  onClick={() => setConfirmPrivate(false)}
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  className="h-8 flex-1 bg-amber-700 text-xs text-white hover:bg-amber-800"
                  onClick={handleMakePrivateConfirm}
                >
                  Confirm
                </Button>
              </div>
            </div>
          ) : (
            <>
              {/* Archived tab: Unarchive → Download */}
              {showArchived && (
                <>
                  <DropdownMenuItem
                    onClick={handleUnarchive}
                    disabled={isUnarchiving}
                    className="cursor-pointer gap-3 rounded-lg px-3 py-3 text-sm font-normal"
                  >
                    <ArchiveRestore className="size-5 shrink-0" />
                    {isUnarchiving ? 'Unarchiving…' : 'Unarchive'}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={handleDownload}
                    disabled={isDownloading}
                    className="cursor-pointer gap-3 rounded-lg px-3 py-3 text-sm font-normal"
                  >
                    <Download className="size-5 shrink-0" />
                    {isDownloading ? 'Downloading…' : 'Download'}
                  </DropdownMenuItem>
                </>
              )}

              {/* Your Datasets order: Edit → Download → Bookmark → Visibility toggle */}
              {!showArchived && showEdit && (
                <>
                  <DropdownMenuItem
                    onClick={() => { navigate(`/datasets/${datasetSlug}/edit`); closeMenu(); }}
                    className="cursor-pointer gap-3 rounded-lg px-3 py-3 text-sm font-normal"
                  >
                    <Pencil className="size-5 shrink-0" />
                    Edit
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={handleDownload}
                    disabled={isDownloading}
                    className="cursor-pointer gap-3 rounded-lg px-3 py-3 text-sm font-normal"
                  >
                    <Download className="size-5 shrink-0" />
                    {isDownloading ? 'Downloading…' : 'Download'}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={handleBookmarkClick}
                    className="cursor-pointer gap-3 rounded-lg px-3 py-3 text-sm font-normal"
                  >
                    <Bookmark
                      className={`size-5 shrink-0 transition-colors ${bookmarked ? 'fill-current' : ''}`}
                    />
                    {bookmarked ? 'Remove Bookmark' : 'Bookmark'}
                  </DropdownMenuItem>
                  {showVisibilityToggle && (
                    <DropdownMenuItem
                      onClick={isPublic ? () => setConfirmPrivate(true) : handleMakePublic}
                      closeOnClick={false}
                      className="cursor-pointer gap-3 rounded-lg px-3 py-3 text-sm font-normal"
                      style={isPublic ? { color: '#b45309' } : undefined}
                    >
                      {isPublic ? (
                        <EyeOff className="size-5 shrink-0" style={{ color: '#b45309' }} />
                      ) : (
                        <Eye className="size-5 shrink-0" />
                      )}
                      {isPublic ? 'Make Private' : 'Make Public'}
                    </DropdownMenuItem>
                  )}
                </>
              )}

              {/* Bookmarks tab order: Bookmark → Download */}
              {!showArchived && !showEdit && (
                <>
                  <DropdownMenuItem
                    onClick={handleBookmarkClick}
                    className="cursor-pointer gap-3 rounded-lg px-3 py-3 text-sm font-normal"
                  >
                    <Bookmark
                      className={`size-5 shrink-0 transition-colors ${bookmarked ? 'fill-current' : ''}`}
                    />
                    {bookmarked ? 'Remove Bookmark' : 'Bookmark'}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={handleDownload}
                    disabled={isDownloading}
                    className="cursor-pointer gap-3 rounded-lg px-3 py-3 text-sm font-normal"
                  >
                    <Download className="size-5 shrink-0" />
                    {isDownloading ? 'Downloading…' : 'Download'}
                  </DropdownMenuItem>
                </>
              )}
            </>
          )}

        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

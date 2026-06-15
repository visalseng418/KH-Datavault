import { useState, useRef, useEffect } from 'react';
import { useEditor, EditorContent, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import LinkExtension from '@tiptap/extension-link';
import { Image as TiptapImage } from '@tiptap/extension-image';
import YoutubeExtension from '@tiptap/extension-youtube';
import { Table as TableExtension, TableRow, TableHeader, TableCell } from '@tiptap/extension-table';
import PlaceholderExtension from '@tiptap/extension-placeholder';
import {
  Undo2, Redo2, Bold, Italic, Strikethrough,
  Link2, Quote, Code, ListOrdered, List,
  Table, Image, Video, Smile, CircleHelp, ChevronDown,
} from 'lucide-react';
import { datasetsApi } from '@/api/datasets';
import { darkToast } from '@/components/ui/dark-toast';

// Transparent 1×1 GIF — CSS shimmer shows through the transparent src
const PLACEHOLDER_SRC =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

const EMOJIS = [
  '😀','😊','😂','🎉','👍','❤️','🔥','✅','⚠️','💡',
  '📊','📈','📉','🗓️','📝','🔍','💾','🌍','🏛️','🇰🇭',
  '👋','🙏','💪','🤔','👀','📌','⭐','🚀','🎯','💬',
];

// Extend Image to support data-upload-id for loading placeholders
const CustomImage = TiptapImage.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      'data-upload-id': {
        default: null,
        parseHTML: (el) => el.getAttribute('data-upload-id'),
        renderHTML: (attrs) =>
          attrs['data-upload-id'] ? { 'data-upload-id': attrs['data-upload-id'] } : {},
      },
    };
  },
});

function isValidUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return ['http:', 'https:'].includes(u.protocol);
  } catch {
    return false;
  }
}

interface ImageMatch {
  pos: number;
  node: { attrs: Record<string, unknown>; nodeSize: number };
  size: number;
}

// Find a node in the doc by attribute value; returns pos + node or null
function findImageByUploadId(doc: Editor['view']['state']['doc'], id: string): ImageMatch | null {
  let result: ImageMatch | null = null;
  doc.descendants((node, pos) => {
    if (result) return false;
    if (node.type.name === 'image' && node.attrs['data-upload-id'] === id) {
      result = { pos, node, size: node.nodeSize };
      return false;
    }
  });
  return result;
}

interface Props {
  datasetId: string;
  initialContent: string;
  onSave: (html: string) => void;
  onCancel: () => void;
}

export function DescriptionEditor({ datasetId, initialContent, onSave, onCancel }: Props) {
  const [isSaving, setIsSaving] = useState(false);

  // Toolbar popovers
  const [showHeadingMenu, setShowHeadingMenu] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showImageMenu, setShowImageMenu] = useState(false);
  const [imageMenuMode, setImageMenuMode] = useState<'menu' | 'url'>('menu');
  const [urlValue, setUrlValue] = useState('');
  const [urlError, setUrlError] = useState('');

  const headingRef = useRef<HTMLDivElement>(null);
  const emojiRef = useRef<HTMLDivElement>(null);
  const imageMenuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Cursor position saved when the image button is clicked, before the
  // file dialog or dropdown steals focus. Falls back to 'end' if the
  // cursor was never explicitly placed (ProseMirror defaults to pos 0).
  const savedInsertPos = useRef<number>(0);

  // Track images uploaded in this edit session for cleanup
  const uploadedImages = useRef<{ url: string; key: string }[]>([]);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] } }),
      LinkExtension.configure({ openOnClick: false }),
      CustomImage,
      YoutubeExtension.configure({ width: 480, height: 270 }),
      TableExtension.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
      PlaceholderExtension.configure({
        placeholder:
          'Share specifics about the context, sources, and inspiration behind your dataset',
      }),
    ],
    content: initialContent || '',
    editorProps: {
      attributes: { class: 'tiptap-content min-h-[160px] px-3 py-3' },
    },
  });

  // Close all popovers on outside click
  useEffect(() => {
    const handle = (e: MouseEvent) => {
      if (headingRef.current && !headingRef.current.contains(e.target as Node))
        setShowHeadingMenu(false);
      if (emojiRef.current && !emojiRef.current.contains(e.target as Node))
        setShowEmojiPicker(false);
      if (imageMenuRef.current && !imageMenuRef.current.contains(e.target as Node)) {
        setShowImageMenu(false);
        setImageMenuMode('menu');
        setUrlValue('');
        setUrlError('');
      }
    };
    document.addEventListener('mousedown', handle);
    return () => document.removeEventListener('mousedown', handle);
  }, []);

  // ── Save ──────────────────────────────────────────────────────────────────────

  const handleSave = async () => {
    if (!editor || isSaving) return;
    if (editor.isEmpty) {
      darkToast('Description cannot be empty');
      return;
    }
    setIsSaving(true);
    try {
      const updated = await datasetsApi.update(datasetId, { description: editor.getHTML() });

      // Delete images uploaded this session that didn't make it into the saved HTML
      const savedHtml = updated.description;
      uploadedImages.current.forEach(({ url, key }) => {
        if (!savedHtml.includes(url)) {
          datasetsApi.deleteDescriptionImage(datasetId, key).catch(() => {});
        }
      });
      uploadedImages.current = [];

      onSave(updated.description);
      darkToast('Description updated successfully');
    } catch {
      darkToast('Error updating description');
    } finally {
      setIsSaving(false);
    }
  };

  // ── Cancel (with R2 cleanup) ──────────────────────────────────────────────────

  const handleCancelWithCleanup = () => {
    uploadedImages.current.forEach(({ key }) => {
      datasetsApi.deleteDescriptionImage(datasetId, key).catch(() => {});
    });
    uploadedImages.current = [];
    onCancel();
  };

  // ── Link ──────────────────────────────────────────────────────────────────────

  const handleLink = () => {
    if (!editor) return;
    const prev = editor.getAttributes('link').href as string | undefined;
    const url = window.prompt('Enter URL:', prev ?? 'https://');
    if (url === null) return;
    if (url === '') editor.chain().focus().unsetLink().run();
    else editor.chain().focus().setLink({ href: url }).run();
  };

  // Returns a chain positioned at the saved cursor spot, or end-of-doc if
  // the cursor was never explicitly placed (ProseMirror default = pos 0/1).
  const chainAtInsertPos = () => {
    if (!editor) return null;
    const pos = savedInsertPos.current;
    return pos > 1
      ? editor.chain().focus().setTextSelection(pos)
      : editor.chain().focus('end');
  };

  // ── Image — file upload ───────────────────────────────────────────────────────

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editor) return;
    e.target.value = ''; // allow re-selecting the same file

    const uploadId = crypto.randomUUID();

    // Insert loading placeholder at the saved cursor position
    chainAtInsertPos()?.insertContent({
      type: 'image',
      attrs: { src: PLACEHOLDER_SRC, alt: '', 'data-upload-id': uploadId },
    }).run();

    try {
      const result = await datasetsApi.uploadDescriptionImage(datasetId, file);
      uploadedImages.current.push(result);

      // Swap placeholder → real image
      const { state, dispatch } = editor.view;
      const found = findImageByUploadId(state.doc, uploadId);
      if (found) {
        dispatch(
          state.tr.setNodeMarkup(found.pos, undefined, {
            ...found.node.attrs,
            src: result.url,
            'data-upload-id': null,
          })
        );
      }
    } catch {
      // Remove the placeholder
      const { state, dispatch } = editor.view;
      const found = findImageByUploadId(state.doc, uploadId);
      if (found) {
        dispatch(state.tr.delete(found.pos, found.pos + found.size));
      }
      darkToast('Image upload failed. Please try again.');
    }
  };

  // ── Image — embed URL ─────────────────────────────────────────────────────────

  const handleUrlInsert = () => {
    if (!editor) return;
    const trimmed = urlValue.trim();
    if (!trimmed) {
      setUrlError('Please enter a URL');
      return;
    }
    if (!isValidUrl(trimmed)) {
      setUrlError('Please enter a valid http/https URL');
      return;
    }
    chainAtInsertPos()?.setImage({ src: trimmed, alt: '' }).run();
    setShowImageMenu(false);
    setImageMenuMode('menu');
    setUrlValue('');
    setUrlError('');
  };

  // ── Video ─────────────────────────────────────────────────────────────────────

  const handleVideo = () => {
    if (!editor) return;
    const url = window.prompt('YouTube URL:');
    if (url) editor.commands.setYoutubeVideo({ src: url });
  };

  // ── Emoji ─────────────────────────────────────────────────────────────────────

  const insertEmoji = (emoji: string) => {
    if (!editor) return;
    editor.chain().focus().insertContent(emoji).run();
    setShowEmojiPicker(false);
  };

  if (!editor) return null;

  // ── Toolbar helpers ───────────────────────────────────────────────────────────

  const headingLabel = editor.isActive('heading', { level: 1 })
    ? 'H1'
    : editor.isActive('heading', { level: 2 })
    ? 'H2'
    : editor.isActive('heading', { level: 3 })
    ? 'H3'
    : 'P';

  const btn = (active: boolean, onClick: () => void, title: string, icon: React.ReactNode) => (
    <button
      type="button"
      onMouseDown={(e) => { e.preventDefault(); onClick(); }}
      title={title}
      className={`rounded p-1.5 transition-colors ${
        active
          ? 'bg-[#0f172a] text-white'
          : 'text-[#0f172a] hover:bg-[#f1f5f9]'
      }`}
    >
      {icon}
    </button>
  );

  const sep = <div className="mx-1 h-5 w-px shrink-0 bg-[#e2e8f0]" />;

  return (
    <div>
      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Toolbar — bottom border only, no surrounding box */}
      <div className="flex flex-wrap items-center gap-0.5 px-2 py-1.5">

        {/* Undo / Redo */}
        {btn(false, () => editor.chain().focus().undo().run(), 'Undo (Ctrl+Z)', <Undo2 className="size-4" />)}
        {btn(false, () => editor.chain().focus().redo().run(), 'Redo (Ctrl+Y)', <Redo2 className="size-4" />)}

        {sep}

        {/* Text size */}
        <div ref={headingRef} className="relative">
          <button
            type="button"
            onMouseDown={(e) => { e.preventDefault(); setShowHeadingMenu((v) => !v); }}
            title="Text size"
            className="flex items-center gap-0.5 rounded px-1.5 py-1.5 text-xs font-semibold text-[#0f172a] transition-colors hover:bg-[#f1f5f9]"
          >
            <span className="w-5 text-center">{headingLabel}</span>
            <ChevronDown className="size-3" />
          </button>
          {showHeadingMenu && (
            <div className="absolute left-0 top-full z-50 mt-1 overflow-hidden rounded-lg border border-[#e2e8f0] bg-white shadow-lg">
              {[
                { label: 'Paragraph', action: () => editor.chain().focus().setParagraph().run() },
                { label: 'Heading 1', action: () => editor.chain().focus().toggleHeading({ level: 1 }).run() },
                { label: 'Heading 2', action: () => editor.chain().focus().toggleHeading({ level: 2 }).run() },
                { label: 'Heading 3', action: () => editor.chain().focus().toggleHeading({ level: 3 }).run() },
              ].map(({ label, action }) => (
                <button
                  key={label}
                  type="button"
                  onMouseDown={(e) => { e.preventDefault(); action(); setShowHeadingMenu(false); }}
                  className="block w-full whitespace-nowrap px-4 py-2 text-left text-sm text-[#0f172a] hover:bg-[#f8fafc]"
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        {btn(editor.isActive('bold'), () => editor.chain().focus().toggleBold().run(), 'Bold (Ctrl+B)', <Bold className="size-4" />)}
        {btn(editor.isActive('italic'), () => editor.chain().focus().toggleItalic().run(), 'Italic (Ctrl+I)', <Italic className="size-4" />)}
        {btn(editor.isActive('strike'), () => editor.chain().focus().toggleStrike().run(), 'Strikethrough', <Strikethrough className="size-4" />)}

        {sep}

        {btn(editor.isActive('link'), handleLink, 'Link', <Link2 className="size-4" />)}
        {btn(editor.isActive('blockquote'), () => editor.chain().focus().toggleBlockquote().run(), 'Blockquote', <Quote className="size-4" />)}
        {btn(editor.isActive('code'), () => editor.chain().focus().toggleCode().run(), 'Inline code', <Code className="size-4" />)}

        {sep}

        {btn(editor.isActive('orderedList'), () => editor.chain().focus().toggleOrderedList().run(), 'Ordered list', <ListOrdered className="size-4" />)}
        {btn(editor.isActive('bulletList'), () => editor.chain().focus().toggleBulletList().run(), 'Bullet list', <List className="size-4" />)}

        {sep}

        {btn(false, () => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(), 'Insert table', <Table className="size-4" />)}

        {/* Image — dropdown */}
        <div ref={imageMenuRef} className="relative">
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              if (!showImageMenu) {
                // Snapshot cursor before the dropdown steals focus
                savedInsertPos.current = editor?.state.selection.from ?? 0;
                setShowImageMenu(true);
                setImageMenuMode('menu');
                setUrlValue('');
                setUrlError('');
              } else {
                setShowImageMenu(false);
              }
            }}
            title="Insert image"
            className="rounded p-1.5 text-[#0f172a] transition-colors hover:bg-[#f1f5f9]"
          >
            <Image className="size-4" />
          </button>

          {showImageMenu && (
            <div className="absolute right-0 top-full z-50 mt-1 min-w-[220px] overflow-hidden rounded-xl border border-[#e2e8f0] bg-white shadow-lg">
              {imageMenuMode === 'menu' ? (
                <>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setShowImageMenu(false);
                      fileInputRef.current?.click();
                    }}
                    className="block w-full px-4 py-3 text-left text-sm text-[#0f172a] hover:bg-[#f8fafc]"
                  >
                    Upload image from computer
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setImageMenuMode('url');
                    }}
                    className="block w-full px-4 py-3 text-left text-sm text-[#0f172a] hover:bg-[#f8fafc]"
                  >
                    Embed image from url
                  </button>
                </>
              ) : (
                <div className="p-3">
                  <div className="flex gap-2">
                    <input
                      autoFocus
                      type="url"
                      value={urlValue}
                      onChange={(e) => { setUrlValue(e.target.value); setUrlError(''); }}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleUrlInsert(); } }}
                      placeholder="Paste image URL..."
                      className="flex-1 rounded-lg border border-[#e2e8f0] px-3 py-1.5 text-sm outline-none focus:border-[#94a3b8]"
                    />
                    <button
                      type="button"
                      onMouseDown={(e) => { e.preventDefault(); handleUrlInsert(); }}
                      className="rounded-lg bg-[#0f172a] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#1e293b]"
                    >
                      Insert
                    </button>
                  </div>
                  {urlError && (
                    <p className="mt-1.5 text-xs text-red-500">{urlError}</p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {btn(false, handleVideo, 'Insert video', <Video className="size-4" />)}

        {sep}

        {/* Emoji */}
        <div ref={emojiRef} className="relative">
          <button
            type="button"
            onMouseDown={(e) => { e.preventDefault(); setShowEmojiPicker((v) => !v); }}
            title="Emoji"
            className="rounded p-1.5 text-[#0f172a] transition-colors hover:bg-[#f1f5f9]"
          >
            <Smile className="size-4" />
          </button>
          {showEmojiPicker && (
            <div className="absolute left-0 top-full z-50 mt-1 grid grid-cols-10 gap-0.5 rounded-lg border border-[#e2e8f0] bg-white p-2 shadow-lg">
              {EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onMouseDown={(e) => { e.preventDefault(); insertEmoji(emoji); }}
                  className="rounded p-1 text-base leading-none hover:bg-[#f1f5f9]"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Help */}
        <button
          type="button"
          title={[
            'Keyboard shortcuts',
            'Ctrl+B — Bold',
            'Ctrl+I — Italic',
            'Ctrl+Z — Undo',
            'Ctrl+Y — Redo',
            'Ctrl+Shift+7 — Ordered list',
            'Ctrl+Shift+8 — Bullet list',
          ].join('\n')}
          className="rounded p-1.5 text-[#0f172a] transition-colors hover:bg-[#f1f5f9]"
        >
          <CircleHelp className="size-4" />
        </button>
      </div>

      {/* Editor content — has its own border */}
      <div className="mt-2 rounded-lg border border-[#e2e8f0] transition-colors focus-within:border-[#94a3b8]">
        <EditorContent editor={editor} />
      </div>

      {/* Footer */}
      <div className="mt-3 flex items-center justify-end gap-4">
        <button
          type="button"
          onClick={handleCancelWithCleanup}
          className="text-sm text-[#64748b] transition-colors hover:text-[#0f172a]"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving}
          className="rounded-full bg-[#0f172a] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1e293b] disabled:opacity-60"
        >
          {isSaving ? 'Saving…' : 'Save'}
        </button>
      </div>
    </div>
  );
}

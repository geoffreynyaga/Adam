import { cn } from '@/lib/utils';
import { useState } from 'react';

export interface TreeNode {
  name: string;
  type: 'file' | 'folder';
  path: string;
  children?: TreeNode[];
}

interface FileTreeProps {
  nodes: TreeNode[];
  selectedPath: string | null;
  onSelect: (path: string) => void;
  depth?: number;
}

// Folder colours cycle by depth
const FOLDER_COLORS = [
  '#F59E0B', // amber
  '#3B82F6', // blue
  '#10B981', // emerald
  '#8B5CF6', // violet
  '#EC4899', // pink
];

function folderColor(depth: number) {
  return FOLDER_COLORS[depth % FOLDER_COLORS.length];
}

function FolderIcon({ open, depth }: { open: boolean; depth: number }) {
  const color = folderColor(depth);
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill={open ? color : 'none'}
      stroke={color}
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="flex-shrink-0"
      style={{ opacity: open ? 0.85 : 1 }}
    >
      <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
    </svg>
  );
}

function MarkdownIcon({ selected }: { selected: boolean }) {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="none"
      stroke={selected ? '#EA580C' : '#9CA3AF'}
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="flex-shrink-0"
    >
      {/* Document outline */}
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      {/* M shape inside */}
      <polyline points="9 13 9 17 11 15 13 17 13 13" />
    </svg>
  );
}

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      width="10"
      height="10"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn('flex-shrink-0 text-stone-300 transition-transform', open && 'rotate-90')}
    >
      <polyline points="9 18 15 12 9 6" />
    </svg>
  );
}

function TreeNodeRow({
  node,
  selectedPath,
  onSelect,
  depth,
}: {
  node: TreeNode;
  selectedPath: string | null;
  onSelect: (path: string) => void;
  depth: number;
}) {
  const [open, setOpen] = useState(depth === 0);
  const indent = depth * 12;

  if (node.type === 'folder') {
    return (
      <div>
        <button
          onClick={() => setOpen(o => !o)}
          className="w-full flex items-center gap-1.5 px-3 py-1 text-left hover:bg-stone-50 transition-colors"
          style={{ paddingLeft: `${12 + indent}px` }}
        >
          <ChevronIcon open={open} />
          <FolderIcon open={open} depth={depth} />
          <span className="text-xs font-medium text-stone-600 truncate">{node.name}</span>
        </button>
        {open && node.children && (
          <div>
            {node.children.map(child => (
              <TreeNodeRow
                key={child.path}
                node={child}
                selectedPath={selectedPath}
                onSelect={onSelect}
                depth={depth + 1}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  const isSelected = selectedPath === node.path;
  const isMd = node.name.endsWith('.md');
  const displayName = isMd ? node.name.replace(/\.md$/, '') : node.name;

  return (
    <button
      onClick={() => onSelect(node.path)}
      className={cn(
        'w-full flex items-center gap-1.5 px-3 py-1 text-left transition-colors',
        isSelected ? 'bg-orange-50 text-stone-900' : 'hover:bg-stone-50 text-stone-600'
      )}
      style={{ paddingLeft: `${12 + indent}px` }}
    >
      {isMd ? <MarkdownIcon selected={isSelected} /> : <MarkdownIcon selected={false} />}
      <span className={cn('text-xs truncate', isSelected && 'text-[#EA580C] font-medium')}>
        {displayName}
      </span>
    </button>
  );
}

export function FileTree({ nodes, selectedPath, onSelect, depth = 0 }: FileTreeProps) {
  return (
    <div>
      {nodes.map(node => (
        <TreeNodeRow
          key={node.path}
          node={node}
          selectedPath={selectedPath}
          onSelect={onSelect}
          depth={depth}
        />
      ))}
    </div>
  );
}

import { Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

interface DiffLine {
    content: string;
    type: 'unchanged' | 'added' | 'removed';
    originalLineNumber?: number;
    newLineNumber?: number;
}

@Component({
    selector: 'app-text-diff',
    standalone: true,
    imports: [CommonModule, FormsModule],
    templateUrl: './text-diff.component.html',
    styleUrl: './text-diff.component.scss'
})
export class TextDiffComponent {
    text1 = signal('');
    text2 = signal('');
    diffResult = signal<DiffLine[]>([]);
    hasDiff = signal(false);
    diffMode = signal<'inline' | 'split'>('inline');
    history = signal<{ text1: string, text2: string, timestamp: number }[]>([]);

    constructor() {
        this.loadHistory();
    }

    loadHistory() {
        const saved = localStorage.getItem('text_diff_history');
        if (saved) {
            try {
                this.history.set(JSON.parse(saved));
            } catch {
                this.history.set([]);
            }
        }
    }

    saveHistory(t1: string, t2: string) {
        if (!t1.trim() && !t2.trim()) return;

        let currentHistory = this.history();
        // Remove duplicate based on content
        currentHistory = currentHistory.filter(item => item.text1 !== t1 || item.text2 !== t2);

        // Add to top
        currentHistory.unshift({
            text1: t1,
            text2: t2,
            timestamp: Date.now()
        });

        // Keep only 5
        currentHistory = currentHistory.slice(0, 5);

        this.history.set(currentHistory);
        localStorage.setItem('text_diff_history', JSON.stringify(currentHistory));
    }

    restoreFromHistory(item: { text1: string, text2: string }) {
        this.text1.set(item.text1);
        this.text2.set(item.text2);
        this.compare();
    }

    deleteHistoryItem(index: number, event: Event) {
        event.stopPropagation();
        const currentHistory = this.history();
        currentHistory.splice(index, 1);
        this.history.set([...currentHistory]);
        localStorage.setItem('text_diff_history', JSON.stringify(currentHistory));
    }

    toggleView(mode: 'inline' | 'split') {
        this.diffMode.set(mode);
    }

    compare() {
        this.saveHistory(this.text1(), this.text2());

        const lines1 = this.text1().split('\n');
        const lines2 = this.text2().split('\n');

        this.diffResult.set(this.computeDiff(lines1, lines2));
        this.hasDiff.set(true);
    }

    computeDiff(oldLines: string[], newLines: string[]): DiffLine[] {
        const result: DiffLine[] = [];

        let i = 0;
        let j = 0;

        while (i < oldLines.length || j < newLines.length) {
            const oldLine = oldLines[i];
            const newLine = newLines[j];

            // Exact match
            if (i < oldLines.length && j < newLines.length && oldLine === newLine) {
                result.push({
                    content: oldLine,
                    type: 'unchanged',
                    originalLineNumber: i + 1,
                    newLineNumber: j + 1
                });
                i++;
                j++;
            } else {
                // Heuristic: Check for insertion or deletion
                let foundMatch = false;

                // Check if oldLine appears later in newLines (Insertion took place before it)
                // Look ahead up to 5 lines
                for (let k = 1; k < 6; k++) {
                    if (j + k < newLines.length && i < oldLines.length && oldLine === newLines[j + k]) {
                        // Lines j to j+k-1 were inserted
                        for (let m = 0; m < k; m++) {
                            result.push({
                                content: newLines[j + m],
                                type: 'added',
                                newLineNumber: j + m + 1
                            });
                        }
                        j += k;
                        foundMatch = true;
                        break; // Will catch the match in next iteration
                    }
                }

                if (!foundMatch) {
                    // Check if newLine appears later in oldLines (Deletion took place)
                    for (let k = 1; k < 6; k++) {
                        if (i + k < oldLines.length && j < newLines.length && newLine === oldLines[i + k]) {
                            // Lines i to i+k-1 were removed
                            for (let m = 0; m < k; m++) {
                                result.push({
                                    content: oldLines[i + m],
                                    type: 'removed',
                                    originalLineNumber: i + m + 1
                                });
                            }
                            i += k;
                            foundMatch = true;
                            break;
                        }
                    }
                }

                if (!foundMatch) {
                    // No match found in lookahead, treat as simple modification (remove then add)
                    // Or end of one file
                    if (i < oldLines.length) {
                        result.push({
                            content: oldLines[i],
                            type: 'removed',
                            originalLineNumber: i + 1
                        });
                        i++;
                    } else if (j < newLines.length) {
                        // Only if oldLines exhausted
                        result.push({
                            content: newLines[j],
                            type: 'added',
                            newLineNumber: j + 1
                        });
                        j++;
                    } else {
                        // Both exhausted (shouldn't happen given loop condition but safe guard)
                        break;
                    }

                    // Note: This naive logic doesn't align "modified" lines nicely (row 1 removed, row 1 added).
                    // It just dumps them sequentially. For a better view, we'd want them paired, 
                    // but for this task, unified diff style (block of removed, block of added) is standard.
                }
            }
        }

        return result;
    }
}

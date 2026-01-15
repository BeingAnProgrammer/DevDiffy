import { Component, signal, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

@Component({
    selector: 'app-json-formatter',
    standalone: true,
    imports: [CommonModule, FormsModule],
    templateUrl: './json-formatter.component.html',
    styleUrl: './json-formatter.component.scss'
})
export class JsonFormatterComponent {
    jsonInput = signal('');
    formattedJsonHtml = signal('');
    errorMessage = signal('');
    history = signal<{ content: string, timestamp: number }[]>([]);
    copied = signal(false);
    isFullScreen = signal(false);

    constructor() {
        this.loadHistory();
    }

    loadHistory() {
        const saved = localStorage.getItem('json_history');
        if (saved) {
            try {
                const parsed = JSON.parse(saved);
                // Migrate old string array to new object structure if needed
                if (Array.isArray(parsed) && parsed.length > 0 && typeof parsed[0] === 'string') {
                    this.history.set(parsed.map((content: string) => ({
                        content,
                        timestamp: Date.now() // formatting wouldn't show real time for old items, but prevents crash
                    })));
                } else {
                    this.history.set(parsed);
                }
            } catch {
                this.history.set([]);
            }
        }
    }

    saveHistory(json: string) {
        let currentHistory = this.history();
        // Remove duplicate based on content
        currentHistory = currentHistory.filter(item => item.content !== json);

        // Add to top
        currentHistory.unshift({
            content: json,
            timestamp: Date.now()
        });

        // Keep only 5
        currentHistory = currentHistory.slice(0, 5);

        this.history.set(currentHistory);
        localStorage.setItem('json_history', JSON.stringify(currentHistory));
    }

    restoreFromHistory(item: { content: string, timestamp: number }) {
        this.jsonInput.set(item.content);
        this.formatJson();
    }

    deleteHistoryItem(index: number, event: Event) {
        event.stopPropagation();
        const currentHistory = this.history();
        currentHistory.splice(index, 1);
        this.history.set([...currentHistory]);
        localStorage.setItem('json_history', JSON.stringify(currentHistory));
    }

    formatJson() {
        this.errorMessage.set('');
        this.formattedJsonHtml.set('');

        if (!this.jsonInput().trim()) {
            return;
        }

        try {
            const parsed = JSON.parse(this.jsonInput());
            const jsonString = JSON.stringify(parsed, null, 2);
            this.formattedJsonHtml.set(this.syntaxHighlight(jsonString));
            this.saveHistory(this.jsonInput()); // Save the raw input
        } catch (e) {
            this.errorMessage.set('Invalid JSON: ' + (e as Error).message);
        }
    }

    copyToClipboard() {
        const json = this.jsonInput();
        if (!json) return;

        try {
            const parsed = JSON.parse(json);
            const content = JSON.stringify(parsed, null, 4);
            navigator.clipboard.writeText(content).then(() => {
                this.copied.set(true);
                setTimeout(() => this.copied.set(false), 2000);
            });
        } catch (e) {
            navigator.clipboard.writeText(json).then(() => {
                this.copied.set(true);
                setTimeout(() => this.copied.set(false), 2000);
            });
        }
    }

    downloadJson() {
        if (!this.formattedJsonHtml()) return;

        // Improve reliability by re-parsing input instead of stripping HTML
        try {
            const parsed = JSON.parse(this.jsonInput());
            const jsonString = JSON.stringify(parsed, null, 2);
            const blob = new Blob([jsonString], { type: 'application/json' });
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'formatted.json';
            a.click();
            window.URL.revokeObjectURL(url);
        } catch (e) {
            console.error('Download failed', e);
        }
    }

    toggleFullScreen() {
        this.isFullScreen.update(v => !v);
    }

    // Handle clicks on the dynamically generated HTML
    @HostListener('click', ['$event'])
    handleClick(event: MouseEvent) {
        const target = event.target as HTMLElement;
        if (target.classList.contains('toggle')) {
            target.classList.toggle('expanded');

            // Find the next sibling that is the collapsible-section
            // The structure is: div.code-line > span.code > span.toggle
            // We need to go: toggle -> span.code -> div.code-line -> next sibling

            // Wait, my HTML generation structure is:
            // <div class="code-line">...<span class="toggle"></span>...</div>
            // <div class="collapsible-section">...</div>

            // So: toggle.parentElement (span.code) .parentElement (div.code-line) .nextElementSibling

            const codeLine = target.closest('.code-line');
            if (codeLine) {
                const section = codeLine.nextElementSibling;
                if (section && section.classList.contains('collapsible-section')) {
                    section.classList.toggle('collapsed');
                }
            }
        }
    }

    syntaxHighlight(json: string): string {
        if (!json) return '';
        try {
            const parsed = JSON.parse(json);
            return this.buildHtml(parsed);
        } catch {
            return '';
        }
    }

    formatPrimitive(value: any): string {
        if (typeof value === 'string') return `<span class="string">"${value}"</span>`;
        if (typeof value === 'number') return `<span class="number">${value}</span>`;
        if (typeof value === 'boolean') return `<span class="boolean">${value}</span>`;
        if (value === null) return `<span class="null">null</span>`;
        return `${value}`;
    }

    buildHtml(data: any): string {
        let line = 1;

        const walkInternal = (item: any, indent: number, suffix: string = '', prefix: string = ''): string => {
            const spaces = ' '.repeat(indent * 4);

            if (item === null || typeof item !== 'object') {
                return `<div class="code-line"><span class="line-num">${line++}</span><span class="code">${spaces}${prefix}${this.formatPrimitive(item)}${suffix}</span></div>`;
            }

            const isArr = Array.isArray(item);
            const keys = Object.keys(item);
            if (keys.length === 0) {
                return `<div class="code-line"><span class="line-num">${line++}</span><span class="code">${spaces}${prefix}${isArr ? '[]' : '{}'}${suffix}</span></div>`;
            }

            let html = '';
            // Open line
            html += `<div class="code-line"><span class="line-num">${line++}</span><span class="code">${spaces}`;
            // Toggle button - removed inline onclick, now handled by HostListener
            html += `<span class="toggle expanded"></span>`;
            html += `${prefix}<span class="bracket">${isArr ? '[' : '{'}</span></span></div>`;

            // Children Wrapper
            html += `<div class="collapsible-section">`;

            keys.forEach((key, i) => {
                const val = item[key];
                const isLast = i === keys.length - 1;
                const childSuffix = isLast ? '' : ',';
                // If array, prefix is empty. If object, prefix is key.
                const childPrefix = isArr ? '' : `<span class="key">"${key}"</span>: `;

                html += walkInternal(val, indent + 1, childSuffix, childPrefix);
            });
            html += `</div>`;

            // Close line
            html += `<div class="code-line"><span class="line-num">${line++}</span><span class="code">${spaces}<span class="bracket">${isArr ? ']' : '}'}</span>${suffix}</span></div>`;
            return html;
        }

        return walkInternal(data, 0);
    }
}

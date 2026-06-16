document.addEventListener('DOMContentLoaded', () => {
    // State management
    let state = {
        releases: [],          // Raw release data from server
        allItems: [],          // Flattened list of individual updates
        filteredItems: [],     // Items after search/filter are applied
        selectedItem: null,    // Currently selected item for the tweet composer
        currentTweetText: '',  // Live tweet text in textarea
        searchQuery: '',       // Search input value
        filterType: 'all',     // Active filter pill
        includeLink: true,     // Toggle whether source link is in tweet
        isLoading: false
    };

    // DOM Elements
    const elements = {
        btnRefresh: document.getElementById('btn-refresh'),
        refreshIcon: document.getElementById('refresh-icon'),
        totalCount: document.getElementById('total-count'),
        searchInput: document.getElementById('search-input'),
        filterWrapper: document.getElementById('filter-wrapper'),
        releasesList: document.getElementById('releases-list'),
        feedLoading: document.getElementById('feed-loading'),
        feedError: document.getElementById('feed-error'),
        errorMessage: document.getElementById('error-message'),
        feedEmpty: document.getElementById('feed-empty'),
        
        // Composer elements
        composerPlaceholder: document.getElementById('composer-placeholder'),
        composerActive: document.getElementById('composer-active'),
        tweetTextarea: document.getElementById('tweet-textarea'),
        charCount: document.getElementById('char-count'),
        charProgress: document.getElementById('char-progress'),
        btnTweet: document.getElementById('btn-tweet'),
        toolTags: document.getElementById('tool-tags'),
        toolUrl: document.getElementById('tool-url'),
        toolClear: document.getElementById('tool-clear')
    };

    // Constant parameters for Progress Ring
    const ringCircle = elements.charProgress;
    const ringRadius = ringCircle.r.baseVal.value;
    const ringCircumference = 2 * Math.PI * ringRadius;

    // Initialize progress ring styles
    ringCircle.style.strokeDasharray = `${ringCircumference} ${ringCircumference}`;
    ringCircle.style.strokeDashoffset = ringCircumference;

    /* ==========================================================================
       API Functions
       ========================================================================== */
    async function fetchReleases() {
        if (state.isLoading) return;
        
        setLoadingState(true);
        try {
            const response = await fetch('/api/releases');
            const data = await response.json();
            
            if (data.success) {
                state.releases = data.releases;
                flattenReleaseItems();
                applyFilterAndSearch();
                elements.feedError.classList.add('hidden');
            } else {
                showError(data.error || 'Failed to parse releases.');
            }
        } catch (error) {
            showError('Network error. Failed to connect to server.');
        } finally {
            setLoadingState(false);
        }
    }

    function setLoadingState(loading) {
        state.isLoading = loading;
        if (loading) {
            elements.refreshIcon.classList.add('spinning');
            elements.btnRefresh.disabled = true;
            elements.releasesList.classList.add('hidden');
            elements.feedLoading.classList.remove('hidden');
            elements.feedEmpty.classList.add('hidden');
        } else {
            elements.refreshIcon.classList.remove('spinning');
            elements.btnRefresh.disabled = false;
            elements.feedLoading.classList.add('hidden');
            elements.releasesList.classList.remove('hidden');
        }
    }

    function showError(message) {
        elements.errorMessage.textContent = message;
        elements.feedError.classList.remove('hidden');
        elements.releasesList.innerHTML = '';
        elements.totalCount.textContent = '0';
    }

    /* ==========================================================================
       Data Processing
       ========================================================================== */
    function flattenReleaseItems() {
        state.allItems = [];
        state.releases.forEach(release => {
            release.items.forEach(item => {
                state.allItems.push({
                    id: `${release.date.replace(/\s+/g, '-')}-${item.id}`,
                    date: release.date,
                    link: release.link,
                    type: item.type,
                    description_html: item.description_html,
                    description_text: item.description_text
                });
            });
        });
    }

    function applyFilterAndSearch() {
        const query = state.searchQuery.toLowerCase().trim();
        const typeFilter = state.filterType;

        state.filteredItems = state.allItems.filter(item => {
            const matchesType = typeFilter === 'all' || item.type.toLowerCase() === typeFilter;
            const matchesSearch = query === '' || 
                item.description_text.toLowerCase().includes(query) || 
                item.date.toLowerCase().includes(query) ||
                item.type.toLowerCase().includes(query);
            return matchesType && matchesSearch;
        });

        elements.totalCount.textContent = state.filteredItems.length;
        renderReleases();
    }

    /* ==========================================================================
       Rendering
       ========================================================================== */
    function renderReleases() {
        if (state.filteredItems.length === 0) {
            elements.feedEmpty.classList.remove('hidden');
            elements.releasesList.innerHTML = '';
            return;
        }

        elements.feedEmpty.classList.add('hidden');

        // Group filtered items by date to display nicely
        const groups = {};
        state.filteredItems.forEach(item => {
            if (!groups[item.date]) {
                groups[item.date] = {
                    date: item.date,
                    link: item.link,
                    items: []
                };
            }
            groups[item.date].items.push(item);
        });

        // Generate HTML
        let html = '';
        Object.values(groups).forEach(group => {
            html += `
                <div class="date-group">
                    <div class="date-header">
                        <span class="date-title">${group.date}</span>
                        <div class="date-line"></div>
                    </div>
            `;

            group.items.forEach(item => {
                const isSelected = state.selectedItem && state.selectedItem.id === item.id;
                const activeCardClass = isSelected ? 'selected-active' : '';
                const activeBtnClass = isSelected ? 'active-select' : '';
                const activeBtnText = isSelected ? '<i class="fa-solid fa-check"></i> Selected' : '<i class="fa-brands fa-x-twitter"></i> Select for Tweet';

                html += `
                    <article class="release-card ${activeCardClass}" data-id="${item.id}" data-type="${item.type.toLowerCase()}">
                        <div class="card-select">
                            <div class="custom-checkbox" aria-label="Select update for tweet">
                                <i class="fa-solid fa-check"></i>
                            </div>
                        </div>
                        <div class="card-body">
                            <div class="card-meta">
                                <span class="card-tag tag-${item.type.toLowerCase()}">${item.type}</span>
                            </div>
                            <div class="card-content">
                                ${item.description_html}
                            </div>
                            <div class="card-actions">
                                <a href="${item.link}" target="_blank" rel="noopener" class="btn-card-action" style="margin-right: auto; text-decoration: none;">
                                    <i class="fa-solid fa-up-right-from-square"></i> Source Docs
                                </a>
                                <button class="btn-card-action btn-select-tweet ${activeBtnClass}" data-id="${item.id}">
                                    ${activeBtnText}
                                </button>
                            </div>
                        </div>
                    </article>
                `;
            });

            html += `</div>`; // Close date-group
        });

        elements.releasesList.innerHTML = html;

        // Attach event listeners to card interactive elements
        attachCardListeners();
    }

    function attachCardListeners() {
        // Handle clicking on card / checkbox to select
        const cards = document.querySelectorAll('.release-card');
        cards.forEach(card => {
            // Checkbox container or checkbox click
            const selectTrigger = card.querySelector('.card-select');
            selectTrigger.addEventListener('click', (e) => {
                e.stopPropagation();
                const id = card.getAttribute('data-id');
                toggleSelectItem(id);
            });
        });

        // Handle clicking the "Select for Tweet" button
        const selectTweetBtns = document.querySelectorAll('.btn-select-tweet');
        selectTweetBtns.forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const id = btn.getAttribute('data-id');
                toggleSelectItem(id);
            });
        });
    }

    /* ==========================================================================
       Tweet Composer Logic
       ========================================================================== */
    function toggleSelectItem(id) {
        const item = state.allItems.find(i => i.id === id);
        
        if (state.selectedItem && state.selectedItem.id === id) {
            // Deselect
            state.selectedItem = null;
            elements.composerActive.classList.add('hidden');
            elements.composerPlaceholder.classList.remove('hidden');
        } else {
            // Select
            state.selectedItem = item;
            elements.composerActive.classList.remove('hidden');
            elements.composerPlaceholder.classList.add('hidden');
            
            // Format draft text
            generateTweetDraft();
        }
        
        // Re-render UI list cards to show checkmarks/button states
        renderReleases();
    }

    function generateTweetDraft() {
        if (!state.selectedItem) return;

        const item = state.selectedItem;
        const prefix = `BigQuery ${item.type} (${item.date}): `;
        const linkStr = state.includeLink ? `\n\nRead more: ${item.link}` : '';
        
        // Length budget calculations
        const fixedLength = prefix.length + linkStr.length;
        const maxDescLength = 280 - fixedLength - 3; // 3 for "..."

        let descText = item.description_text;
        if (prefix.length + descText.length + linkStr.length > 280) {
            descText = descText.substring(0, maxDescLength) + '...';
        }

        state.currentTweetText = `${prefix}${descText}${linkStr}`;
        elements.tweetTextarea.value = state.currentTweetText;
        updateCharCounter();
    }

    function updateCharCounter() {
        const text = elements.tweetTextarea.value;
        state.currentTweetText = text;
        
        const length = text.length;
        const remaining = 280 - length;
        
        elements.charCount.textContent = remaining;
        
        // Circular progress circle offset
        const percentage = Math.min(length / 280, 1);
        const offset = ringCircumference - (percentage * ringCircumference);
        elements.charProgress.style.strokeDashoffset = offset;

        // Color transitions for warnings
        if (remaining < 0) {
            elements.charProgress.style.stroke = 'var(--danger)';
            elements.charCount.style.color = 'var(--danger)';
            elements.btnTweet.disabled = true;
        } else if (remaining <= 20) {
            elements.charProgress.style.stroke = 'var(--warning)';
            elements.charCount.style.color = 'var(--warning)';
            elements.btnTweet.disabled = false;
        } else {
            elements.charProgress.style.stroke = 'var(--primary)';
            elements.charCount.style.color = 'var(--text-secondary)';
            elements.btnTweet.disabled = length === 0;
        }
    }

    /* ==========================================================================
       Event Listeners
       ========================================================================== */
    
    // Refresh button click
    elements.btnRefresh.addEventListener('click', fetchReleases);

    // Search input typing (debounced)
    let searchTimeout;
    elements.searchInput.addEventListener('input', (e) => {
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => {
            state.searchQuery = e.target.value;
            applyFilterAndSearch();
        }, 300);
    });

    // Filter pill selections
    elements.filterWrapper.addEventListener('click', (e) => {
        if (e.target.classList.contains('filter-pill')) {
            // Toggle active state
            document.querySelectorAll('.filter-pill').forEach(pill => pill.classList.remove('active'));
            e.target.classList.add('active');
            
            state.filterType = e.target.getAttribute('data-filter');
            applyFilterAndSearch();
        }
    });

    // Textarea manual edits
    elements.tweetTextarea.addEventListener('input', updateCharCounter);

    // Tweet formatting helper tools
    elements.toolTags.addEventListener('click', () => {
        if (!state.selectedItem) return;
        const currentText = elements.tweetTextarea.value;
        const tags = ' #GoogleCloud #BigQuery';
        
        if (!currentText.includes(tags)) {
            elements.tweetTextarea.value = currentText + tags;
            updateCharCounter();
        }
    });

    elements.toolUrl.addEventListener('click', () => {
        if (!state.selectedItem) return;
        state.includeLink = !state.includeLink;
        
        // Re-generate draft with new url setting
        generateTweetDraft();
    });

    elements.toolClear.addEventListener('click', () => {
        state.selectedItem = null;
        elements.composerActive.classList.add('hidden');
        elements.composerPlaceholder.classList.remove('hidden');
        renderReleases();
    });

    // Tweet action trigger (Twitter Intent)
    elements.btnTweet.addEventListener('click', () => {
        if (state.currentTweetText.length === 0 || state.currentTweetText.length > 280) return;
        
        const encodedText = encodeURIComponent(state.currentTweetText);
        const twitterIntentUrl = `https://twitter.com/intent/tweet?text=${encodedText}`;
        window.open(twitterIntentUrl, '_blank', 'noopener,noreferrer');
    });

    /* ==========================================================================
       App Initialization
       ========================================================================== */
    fetchReleases();
});

```javascript
--- START OF FILE calfnote-pwa/js/script.js ---
document.addEventListener('DOMContentLoaded', () => {

    // --- SERVICE WORKER REGISTRATION ---
    // Service Workerはルートに配置されたsw.jsを参照します
    if ('serviceWorker' in navigator) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('./sw.js').then(registration => {
                console.log('ServiceWorker registration successful with scope: ', registration.scope);
            }, err => {
                console.log('ServiceWorker registration failed: ', err);
            });
        });
    }

    // --- DATA MANAGEMENT LAYER ---
    const DB_KEY = 'calfNoteData';

    const getInitialData = () => ({
        cows: [],
        events: [],
        settings: {
            castrationAge: 180,
            vaccineTypes: [
                { id: crypto.randomUUID(), name: 'RSウイルスワクチン', startAge: 30, endAge: 60 },
                { id: crypto.randomUUID(), name: 'クロストリジウムワクチン', startAge: 90, endAge: 120 },
            ]
        }
    });

    let appData = loadData();

    function loadData() {
        const data = localStorage.getItem(DB_KEY);
        if (data) {
            return JSON.parse(data);
        } else {
            const initialData = getInitialData();
            saveData(initialData);
            return initialData;
        }
    }

    function saveData(data = appData) {
        localStorage.setItem(DB_KEY, JSON.stringify(data));
        showToast('データが保存されました');
    }

    // --- UI HELPER FUNCTIONS ---
    const showToast = (message) => {
        const toast = document.getElementById('toast');
        toast.textContent = message;
        toast.classList.add('show');
        setTimeout(() => {
            toast.classList.remove('show');
        }, 3000);
    };
    
    const getAgeInDays = (birthDate) => {
        const today = new Date();
        const birth = new Date(birthDate);
        const diffTime = Math.abs(today - birth);
        return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    };

    const getAgeInMonths = (birthDate) => {
        const today = new Date();
        const birth = new Date(birthDate);
        let months = (today.getFullYear() - birth.getFullYear()) * 12;
        months -= birth.getMonth();
        months += today.getMonth();
        return months <= 0 ? 0 : months;
    };
    
    const formatDate = (dateString) => {
        if (!dateString) return 'N/A';
        const date = new Date(dateString);
        return date.toLocaleDateString('ja-JP');
    };

    // --- PAGE NAVIGATION ---
    const pages = document.querySelectorAll('.page');
    const navButtons = document.querySelectorAll('.nav-btn');

    const navigateTo = (pageId) => {
        pages.forEach(page => page.classList.remove('active'));
        document.getElementById(`page-${pageId}`).classList.add('active');
        
        navButtons.forEach(btn => {
            btn.classList.toggle('active', btn.dataset.page === pageId);
        });
        
        // Refresh page content on navigation
        switch (pageId) {
            case 'dashboard': renderDashboard(); break;
            case 'cow-list': renderCowList(); break;
            case 'add-cow': resetAddCowForm(); break;
            case 'bulk-health': renderBulkHealth(); break;
            case 'bulk-vaccine': renderBulkVaccine(); break;
            case 'settings': renderSettings(); break;
        }
    };

    navButtons.forEach(button => {
        button.addEventListener('click', () => {
            navigateTo(button.dataset.page);
        });
    });

    // --- DASHBOARD (いい牛つくろう) ---
    const renderDashboard = () => {
        const nonShippedCows = appData.cows.filter(c => !c.isShipped);
        const totalCount = nonShippedCows.length;
        const calfCount = nonShippedCows.filter(c => !c.isBreeding).length;
        const breedingCount = nonShippedCows.filter(c => c.isBreeding).length;
        
        let totalMonths = 0;
        let calfForAvgCount = 0;
        nonShippedCows.forEach(c => {
            if (!c.isBreeding) {
                totalMonths += getAgeInMonths(c.birthDate);
                calfForAvgCount++;
            }
        });
        const avgMonths = calfForAvgCount > 0 ? (totalMonths / calfForAvgCount).toFixed(1) : 0;

        document.getElementById('summary-content').innerHTML = `
            <p><strong>総頭数:</strong> ${totalCount}頭</p>
            <p><strong>子牛:</strong> ${calfCount}頭</p>
            <p><strong>育成牛:</strong> ${breedingCount}頭</p>
            <p><strong>子牛の平均月齢:</strong> ${avgMonths}ヶ月</p>
        `;
        
        renderTodoList();
        renderEvents();
    };

    const renderTodoList = () => {
        const todoList = document.getElementById('todo-list');
        todoList.innerHTML = '';
        const today = new Date();
        today.setHours(0,0,0,0);

        // 1. 治療中の牛
        appData.cows.forEach(cow => {
            if (!cow.isShipped && cow.healthRecords.some(r => r.isTreating)) {
                const li = document.createElement('li');
                li.innerHTML = `<i class="fa-solid fa-triangle-exclamation" style="color:var(--danger-color)"></i> <strong>治療中:</strong> ${cow.name}`;
                li.onclick = () => showCowDetailsModal(cow.id);
                li.style.cursor = 'pointer';
                todoList.appendChild(li);
            }
        });

        // 2. ワクチン未接種の牛
        appData.cows.forEach(cow => {
            if (!cow.isShipped) {
                const ageDays = getAgeInDays(cow.birthDate);
                appData.settings.vaccineTypes.forEach(vType => {
                    const isVaccinated = cow.vaccineRecords.some(v => v.name === vType.name);
                    if (!isVaccinated && ageDays >= vType.startAge && ageDays <= vType.endAge) {
                        const li = document.createElement('li');
                        li.innerHTML = `<i class="fa-solid fa-syringe" style="color:var(--warning-color)"></i> <strong>ワクチン推奨:</strong> ${cow.name} (${vType.name})`;
                        li.onclick = () => showCowDetailsModal(cow.id);
                        li.style.cursor = 'pointer';
                        todoList.appendChild(li);
                    }
                });
            }
        });

        // 3. 近々のイベント
        const sortedEvents = appData.events.filter(e => new Date(e.date) >= today).sort((a,b) => new Date(a.date) - new Date(b.date));
        sortedEvents.forEach(event => {
             const li = document.createElement('li');
             li.innerHTML = `<i class="fa-solid fa-calendar-check" style="color:var(--info-color)"></i> <strong>予定:</strong> ${formatDate(event.date)} - ${event.content}`;
             todoList.appendChild(li);
        });

        if (todoList.children.length === 0) {
            todoList.innerHTML = '<li>現在、ToDoはありません。</li>';
        }
    };
    
    const renderEvents = () => {
        const eventsList = document.getElementById('events-list');
        eventsList.innerHTML = '';
        appData.events
            .sort((a, b) => new Date(a.date) - new Date(b.date))
            .forEach(event => {
                const eventEl = document.createElement('div');
                eventEl.style.display = 'flex';
                eventEl.style.justifyContent = 'space-between';
                eventEl.style.padding = '0.5rem 0';
                eventEl.innerHTML = `
                    <span><strong>${formatDate(event.date)}:</strong> ${event.content}</span>
                    <button class="btn btn-danger btn-sm">×</button>
                `;
                eventEl.querySelector('button').onclick = () => {
                    if (confirm('このイベントを削除しますか？')) {
                        appData.events = appData.events.filter(e => e.id !== event.id);
                        saveData();
                        renderDashboard();
                    }
                };
                eventsList.appendChild(eventEl);
            });
    };
    
    document.getElementById('add-event-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const date = document.getElementById('event-date').value;
        const content = document.getElementById('event-content').value;
        appData.events.push({ id: crypto.randomUUID(), date, content });
        saveData();
        renderDashboard();
        e.target.reset();
    });

    // --- COW LIST PAGE ---
    let currentCowListCategory = 'calves';

    const renderCowList = (searchTerm = '') => {
        const listContent = document.getElementById('cow-list-content');
        listContent.innerHTML = '';
        const searchLower = searchTerm.toLowerCase();

        const getFilteredCows = () => {
            let cows = appData.cows;
            switch(currentCowListCategory) {
                case 'calves':
                    return cows.filter(c => !c.isShipped && !c.isBreeding);
                case 'breeding':
                    return cows.filter(c => !c.isShipped && c.isBreeding);
                case 'shipped':
                    return cows.filter(c => c.isShipped);
            }
            return [];
        };

        const cowsToDisplay = getFilteredCows().filter(cow => 
            cow.name.toLowerCase().includes(searchLower) ||
            cow.individualId.includes(searchTerm) ||
            cow.individualId.endsWith(searchTerm)
        );

        if (cowsToDisplay.length === 0) {
            listContent.innerHTML = '<p>対象の牛がいません。</p>';
            return;
        }

        cowsToDisplay
            .sort((a, b) => new Date(b.birthDate) - new Date(a.birthDate)) // 新しい順
            .forEach(cow => {
            const ageMonths = getAgeInMonths(cow.birthDate);
            const card = document.createElement('div');
            card.className = 'card';
            card.style.cursor = 'pointer';
            card.dataset.cowId = cow.id;
            
            let status = `${ageMonths}ヶ月齢`;
            if(cow.isShipped) {
                status = `販売日: ${formatDate(cow.shippingInfo.date)}`;
            } else if (cow.healthRecords.some(r => r.isTreating)) {
                status += ' <span style="color:var(--danger-color); font-weight:bold;">治療中</span>';
            }

            card.innerHTML = `
                <div style="display: flex; justify-content: space-between; align-items: center;">
                    <div>
                        <h5 class="mb-0">${cow.name} <small>(${cow.gender})</small></h5>
                        <small>ID: ${cow.individualId}</small>
                    </div>
                    <div>${status}</div>
                </div>
            `;
            card.addEventListener('click', () => showCowDetailsModal(cow.id));
            listContent.appendChild(card);
        });
    };
    
    document.getElementById('search-cow').addEventListener('input', (e) => {
        renderCowList(e.target.value);
    });

    document.getElementById('cow-list-tabs').addEventListener('click', (e) => {
        if (e.target.matches('.tab-item')) {
            document.querySelectorAll('#cow-list-tabs .tab-item').forEach(tab => tab.classList.remove('active'));
            e.target.classList.add('active');
            currentCowListCategory = e.target.dataset.category;
            
            // 出荷済み牛検索エリアの表示切替
            const shippedSearchArea = document.getElementById('shipped-cow-search-area');
            shippedSearchArea.classList.toggle('d-none', currentCowListCategory !== 'shipped');

            renderCowList(document.getElementById('search-cow').value);
        }
    });

    // --- SHIPPED COW SEARCH ---
    document.getElementById('search-shipped-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const childIdQuery = document.getElementById('search-shipped-child-id').value.trim();
        const damIdQuery = document.getElementById('search-shipped-dam-id').value.trim();
        const resultsContainer = document.getElementById('shipped-search-results');
        resultsContainer.innerHTML = '';
        
        if (!childIdQuery && !damIdQuery) {
            resultsContainer.innerHTML = '<p>子牛または母牛のIDを入力してください。</p>';
            return;
        }

        const shippedCows = appData.cows.filter(c => c.isShipped);
        const results = shippedCows.filter(cow => {
            const childMatch = childIdQuery ? (cow.individualId === childIdQuery || cow.individualId.endsWith(childIdQuery)) : true;
            const damMatch = damIdQuery ? (cow.damId === damIdQuery || (cow.damId && cow.damId.endsWith(damIdQuery))) : true;
            return childMatch && damMatch;
        });

        if (results.length === 0) {
            resultsContainer.innerHTML = '<p>該当する出荷情報が見つかりませんでした。</p>';
        } else {
            const list = document.createElement('ul');
            results.forEach(cow => {
                const item = document.createElement('li');
                item.innerHTML = `<strong>${cow.name}</strong> (ID: ${cow.individualId}) - 販売日: ${formatDate(cow.shippingInfo.date)}, 価格: ${cow.shippingInfo.price?.toLocaleString()}円`;
                item.style.cursor = 'pointer';
                item.onclick = () => showCowDetailsModal(cow.id);
                list.appendChild(item);
            });
            resultsContainer.appendChild(list);
        }
    });

    // --- ADD COW PAGE ---
    const resetAddCowForm = () => {
        document.getElementById('add-cow-form').reset();
        document.getElementById('cow-birthdate').value = new Date().toISOString().split('T')[0];
        handleGenderChange();
    };

    const handleGenderChange = () => {
        const gender = document.getElementById('cow-gender').value;
        const breedingCheckboxGroup = document.getElementById('is-breeding-checkbox-group');
        breedingCheckboxGroup.classList.toggle('d-none', gender !== 'メス');
    };
    
    document.getElementById('cow-gender').addEventListener('change', handleGenderChange);

    document.getElementById('add-cow-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const newCow = {
            id: crypto.randomUUID(),
            name: document.getElementById('cow-name').value,
            individualId: document.getElementById('cow-id').value,
            birthDate: document.getElementById('cow-birthdate').value,
            gender: document.getElementById('cow-gender').value,
            sire: document.getElementById('cow-sire').value,
            damId: document.getElementById('cow-dam-id').value,
            mgs: document.getElementById('cow-mgs').value,
            birthSize: parseInt(document.getElementById('cow-birth-size').value),
            birthMemo: document.getElementById('cow-birth-memo').value,
            isCastrated: false,
            isBreeding: document.getElementById('cow-is-breeding').checked && document.getElementById('cow-gender').value === 'メス',
            isShipped: false,
            healthRecords: [],
            vaccineRecords: [],
            shippingInfo: { date: null, weight: null, price: null, destination: '', memo: '' }
        };
        appData.cows.push(newCow);
        saveData();
        showToast(`${newCow.name}を登録しました`);
        navigateTo('cow-list');
    });

    // --- BULK MANAGEMENT PAGES ---
    const renderBulkHealth = () => {
        const tableBody = document.getElementById('bulk-health-table-body');
        tableBody.innerHTML = '';
        const calves = appData.cows.filter(c => !c.isShipped && !c.isBreeding);
        
        calves.forEach(cow => {
            const tr = document.createElement('tr');
            tr.dataset.cowId = cow.id;
            tr.innerHTML = `
                <td>${cow.name}</td>
                <td>
                    <select class="form-select">
                        <option value=""></option>
                        <option value="正常">正常</option>
                        <option value="下痢">下痢</option>
                        <option value="咳">咳</option>
                        <option value="食欲不振">食欲不振</option>
                        <option value="その他">その他</option>
                    </select>
                </td>
                <td><input type="number" step="0.1" class="form-control" placeholder="38.5"></td>
                <td><input type="text" class="form-control"></td>
            `;
            tableBody.appendChild(tr);
        });
    };

    document.getElementById('save-bulk-health').addEventListener('click', () => {
        const rows = document.querySelectorAll('#bulk-health-table-body tr');
        const date = new Date().toISOString().split('T')[0];
        let updatedCount = 0;

        rows.forEach(row => {
            const condition = row.cells[1].querySelector('select').value;
            if (condition) {
                const cowId = row.dataset.cowId;
                const cow = appData.cows.find(c => c.id === cowId);
                const temp = row.cells[2].querySelector('input').value;
                const memo = row.cells[3].querySelector('input').value;
                
                let treatment = temp ? `体温: ${temp}℃` : '';
                if(memo) treatment += (treatment ? ', ' : '') + memo;
                
                cow.healthRecords.push({
                    id: crypto.randomUUID(),
                    date,
                    condition,
                    treatment: treatment || '観察',
                    isTreating: condition !== '正常'
                });
                updatedCount++;
            }
        });

        if (updatedCount > 0) {
            saveData();
            showToast(`${updatedCount}頭の健康状態を保存しました`);
            navigateTo('dashboard');
        } else {
            showToast('入力されたデータがありません');
        }
    });

    const renderBulkVaccine = () => {
        const tableHead = document.getElementById('bulk-vaccine-table-head');
        const tableBody = document.getElementById('bulk-vaccine-table-body');
        const vaccineTypes = appData.settings.vaccineTypes;
        
        // Render header
        let headHtml = '<tr><th>名前</th>';
        vaccineTypes.forEach(v => headHtml += `<th>${v.name}</th>`);
        headHtml += '</tr>';
        tableHead.innerHTML = headHtml;

        // Render body
        tableBody.innerHTML = '';
        const cowsToDisplay = appData.cows.filter(c => !c.isShipped);
        cowsToDisplay.forEach(cow => {
            const tr = document.createElement('tr');
            tr.dataset.cowId = cow.id;
            let rowHtml = `<td>${cow.name}</td>`;
            vaccineTypes.forEach(vType => {
                const isVaccinated = cow.vaccineRecords.some(v => v.name === vType.name);
                rowHtml += `<td><input type="checkbox" data-vaccine-name="${vType.name}" ${isVaccinated ? 'checked' : ''}></td>`;
            });
            tr.innerHTML = rowHtml;
            tableBody.appendChild(tr);
        });
    };

    document.getElementById('save-bulk-vaccine').addEventListener('click', () => {
        const rows = document.querySelectorAll('#bulk-vaccine-table-body tr');
        const date = new Date().toISOString().split('T')[0];
        let updatedCount = 0;

        rows.forEach(row => {
            const cowId = row.dataset.cowId;
            const cow = appData.cows.find(c => c.id === cowId);
            const checkboxes = row.querySelectorAll('input[type="checkbox"]');
            
            checkboxes.forEach(cb => {
                const vaccineName = cb.dataset.vaccineName;
                const isAlreadyVaccinated = cow.vaccineRecords.some(v => v.name === vaccineName);

                if (cb.checked && !isAlreadyVaccinated) {
                    cow.vaccineRecords.push({ id: crypto.randomUUID(), name: vaccineName, date });
                    updatedCount++;
                } else if (!cb.checked && isAlreadyVaccinated) {
                    // ここでは削除は実装しない（誤操作防止）。削除は個体詳細から。
                }
            });
        });
        
        if (updatedCount > 0) {
            saveData();
            showToast(`${updatedCount}件のワクチン接種を記録しました`);
            navigateTo('dashboard');
        } else {
            showToast('変更された項目はありませんでした');
        }
    });

    // --- SETTINGS PAGE ---
    const renderSettings = () => {
        // General settings
        document.getElementById('setting-castration-age').value = appData.settings.castrationAge;
        
        // Vaccine types
        const vaccineList = document.getElementById('vaccine-types-list');
        vaccineList.innerHTML = '';
        appData.settings.vaccineTypes.forEach(vType => {
            const item = document.createElement('div');
            item.style.display = 'flex';
            item.style.justifyContent = 'space-between';
            item.style.padding = '0.5rem 0';
            item.innerHTML = `
                <span>${vType.name} (推奨: ${vType.startAge}日齢〜${vType.endAge}日齢)</span>
                <button class="btn btn-danger btn-sm" data-id="${vType.id}">×</button>
            `;
            item.querySelector('button').onclick = (e) => {
                const id = e.target.dataset.id;
                if(confirm('このワクチン設定を削除しますか？\n（既存の接種記録は削除されません）')) {
                    appData.settings.vaccineTypes = appData.settings.vaccineTypes.filter(v => v.id !== id);
                    saveData();
                    renderSettings();
                }
            };
            vaccineList.appendChild(item);
        });
    };
    
    document.getElementById('general-settings-form').addEventListener('submit', (e) => {
        e.preventDefault();
        appData.settings.castrationAge = parseInt(document.getElementById('setting-castration-age').value);
        saveData();
        showToast('一般設定を保存しました');
    });

    document.getElementById('add-vaccine-type-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const newVaccine = {
            id: crypto.randomUUID(),
            name: document.getElementById('vaccine-type-name').value,
            startAge: parseInt(document.getElementById('vaccine-start-age').value),
            endAge: parseInt(document.getElementById('vaccine-end-age').value)
        };
        appData.settings.vaccineTypes.push(newVaccine);
        saveData();
        renderSettings();
        e.target.reset();
    });
    
    // Data Export/Import
    document.getElementById('export-data-btn').addEventListener('click', () => {
        const dataStr = JSON.stringify(appData, null, 2);
        const blob = new Blob([dataStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const date = new Date().toISOString().slice(0, 10);
        a.href = url;
        a.download = `calfnote_backup_${date}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        showToast('データがエクスポートされました');
    });
    
    document.getElementById('import-data-file').addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;

        if (!confirm('本当にデータをインポートしますか？\n現在のすべてのデータは、ファイルの内容に置き換えられます。この操作は元に戻せません。')) {
            e.target.value = ''; // Reset file input
            return;
        }

        if (!confirm('【最終確認】インポートを実行します。よろしいですか？')) {
            e.target.value = ''; // Reset file input
            return;
        }
        
        const reader = new FileReader();
        reader.onload = (event) => {
            try {
                const importedData = JSON.parse(event.target.result);
                // Basic validation
                if (importedData.cows && importedData.settings) {
                    appData = importedData;
                    saveData();
                    showToast('データのインポートが完了しました。');
                    navigateTo('dashboard'); // Refresh UI
                } else {
                    throw new Error('無効なデータ形式です。');
                }
            } catch (error) {
                alert('ファイルの読み込みに失敗しました: ' + error.message);
            } finally {
                e.target.value = ''; // Reset file input
            }
        };
        reader.readAsText(file);
    });

    // --- COW DETAILS MODAL ---
    const modal = document.getElementById('cow-details-modal');
    let currentEditingCowId = null;

    const showCowDetailsModal = (cowId) => {
        currentEditingCowId = cowId;
        const cow = appData.cows.find(c => c.id === cowId);
        if (!cow) return;

        document.getElementById('modal-cow-name').textContent = cow.name;
        renderModalInfo(cow);
        renderModalHealth(cow);
        renderModalVaccine(cow);
        renderModalShipping(cow);
        
        // Show modal and set default tab
        switchModalSection('info');
        modal.style.display = 'block';
    };
    
    const closeModal = () => {
        modal.style.display = 'none';
        currentEditingCowId = null;
        renderCowList(); // Refresh list in case of changes
    };
    
    document.getElementById('modal-close-btn').addEventListener('click', closeModal);
    window.addEventListener('click', (e) => {
        if (e.target === modal) closeModal();
    });

    // Modal Navigation
    document.getElementById('modal-tabs').addEventListener('click', (e) => {
        if (e.target.matches('.tab-item')) {
            switchModalSection(e.target.dataset.section);
        }
    });
    
    const switchModalSection = (sectionId) => {
        document.querySelectorAll('#modal-tabs .tab-item').forEach(tab => tab.classList.remove('active'));
        document.querySelector(`#modal-tabs .tab-item[data-section="${sectionId}"]`).classList.add('active');
        
        document.querySelectorAll('.modal-section').forEach(section => {
            section.style.display = 'none';
        });
        document.getElementById(`modal-section-${sectionId}`).style.display = 'block';
    };
    
    // Modal Section: Basic Info
    const renderModalInfo = (cow) => {
        const form = document.getElementById('modal-info-form');
        form.innerHTML = `
            <input type="hidden" name="id" value="${cow.id}">
            <div class="form-group"><label>個体名</label><input type="text" name="name" class="form-control" value="${cow.name}"></div>
            <div class="form-group"><label>個体識別番号</label><input type="text" name="individualId" class="form-control" value="${cow.individualId}" pattern="\\d{10}"></div>
            <div class="form-group"><label>生年月日</label><input type="date" name="birthDate" class="form-control" value="${cow.birthDate}"></div>
            <div class="form-group"><label>父の種雄牛</label><input type="text" name="sire" class="form-control" value="${cow.sire || ''}"></div>
            <div class="form-group"><label>母牛の個体識別番号</label><input type="text" name="damId" class="form-control" value="${cow.damId || ''}" pattern="\\d{10}"></div>
            <div class="form-group"><label>母の父の種雄牛</label><input type="text" name="mgs" class="form-control" value="${cow.mgs || ''}"></div>
            <div class="form-group"><label>出生時サイズ</label><input type="number" name="birthSize" class="form-control" min="1" max="5" value="${cow.birthSize}"></div>
            <div class="form-group"><label>出生時メモ</label><textarea name="birthMemo" class="form-control">${cow.birthMemo || ''}</textarea></div>
            ${cow.gender === 'オス' ? `
                <div class="form-check">
                    <input type="checkbox" name="isCastrated" class="form-check-input" ${cow.isCastrated ? 'checked' : ''}>
                    <label>去勢済み</label>
                </div>` : ''
            }
            ${cow.gender === 'メス' ? `
                 <div class="form-check">
                    <input type="checkbox" name="isBreeding" class="form-check-input" ${cow.isBreeding ? 'checked' : ''}>
                    <label>育成牛</label>
                </div>` : ''
            }
            <button type="submit" class="btn btn-primary btn-block">基本情報を更新</button>
        `;
    };
    
    document.getElementById('modal-info-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const formData = new FormData(e.target);
        const cow = appData.cows.find(c => c.id === currentEditingCowId);
        
        cow.name = formData.get('name');
        cow.individualId = formData.get('individualId');
        cow.birthDate = formData.get('birthDate');
        cow.sire = formData.get('sire');
        cow.damId = formData.get('damId');
        cow.mgs = formData.get('mgs');
        cow.birthSize = parseInt(formData.get('birthSize'));
        cow.birthMemo = formData.get('birthMemo');
        if (cow.gender === 'オス') cow.isCastrated = formData.has('isCastrated');
        if (cow.gender === 'メス') cow.isBreeding = formData.has('isBreeding');

        saveData();
        document.getElementById('modal-cow-name').textContent = cow.name;
        showToast('基本情報を更新しました');
    });

    document.getElementById('delete-cow-btn').addEventListener('click', () => {
        if(confirm('この牛に関するすべてのデータを完全に削除します。この操作は元に戻せません。\n本当によろしいですか？')) {
            appData.cows = appData.cows.filter(c => c.id !== currentEditingCowId);
            saveData();
            showToast('牛のデータを削除しました');
            closeModal();
        }
    });

    // Modal Section: Health
    const renderModalHealth = (cow) => {
        document.getElementById('modal-add-health-form').reset();
        document.querySelector('#modal-add-health-form input[name="health-date"]').value = new Date().toISOString().split('T')[0];

        const historyDiv = document.getElementById('modal-health-history');
        historyDiv.innerHTML = '';
        cow.healthRecords.sort((a,b) => new Date(b.date) - new Date(a.date)).forEach(rec => {
            const item = document.createElement('div');
            item.className = 'card mt-2';
            item.innerHTML = `
                <p><strong>日付:</strong> ${formatDate(rec.date)} ${rec.isTreating ? '<span style="color:var(--danger-color);font-weight:bold;">(治療中)</span>' : ''}</p>
                <p><strong>症状:</strong> ${rec.condition}</p>
                <p><strong>処置:</strong> ${rec.treatment}</p>
                <button class="btn btn-danger btn-sm" data-id="${rec.id}">削除</button>
            `;
            item.querySelector('button').onclick = (e) => {
                const recId = e.target.dataset.id;
                cow.healthRecords = cow.healthRecords.filter(r => r.id !== recId);
                saveData();
                renderModalHealth(cow);
            };
            historyDiv.appendChild(item);
        });
    };

    document.getElementById('modal-add-health-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const cow = appData.cows.find(c => c.id === currentEditingCowId);
        const newRecord = {
            id: crypto.randomUUID(),
            date: e.target['health-date'].value,
            condition: e.target['health-condition'].value,
            treatment: e.target['health-treatment'].value,
            isTreating: e.target['health-is-treating'].checked
        };
        cow.healthRecords.push(newRecord);
        saveData();
        renderModalHealth(cow);
        renderDashboard(); // ToDoリスト更新のため
    });

    // Modal Section: Vaccine
    const renderModalVaccine = (cow) => {
        document.getElementById('modal-add-vaccine-form').reset();
        document.querySelector('#modal-add-vaccine-form input[name="vaccine-date"]').value = new Date().toISOString().split('T')[0];
        
        const vaccineSelect = document.querySelector('#modal-add-vaccine-form select[name="vaccine-name"]');
        vaccineSelect.innerHTML = '';
        appData.settings.vaccineTypes.forEach(vType => {
            const option = document.createElement('option');
            option.value = vType.name;
            option.textContent = vType.name;
            vaccineSelect.appendChild(option);
        });

        const historyDiv = document.getElementById('modal-vaccine-history');
        historyDiv.innerHTML = '';
        cow.vaccineRecords.sort((a,b) => new Date(b.date) - new Date(a.date)).forEach(rec => {
            const item = document.createElement('div');
            item.className = 'card mt-2';
            item.innerHTML = `
                <p><strong>ワクチン名:</strong> ${rec.name}</p>
                <p><strong>接種日:</strong> ${formatDate(rec.date)}</p>
                <button class="btn btn-danger btn-sm" data-id="${rec.id}">削除</button>
            `;
            item.querySelector('button').onclick = (e) => {
                const recId = e.target.dataset.id;
                cow.vaccineRecords = cow.vaccineRecords.filter(r => r.id !== recId);
                saveData();
                renderModalVaccine(cow);
                renderDashboard(); // ToDoリスト更新のため
            };
            historyDiv.appendChild(item);
        });
    };

    document.getElementById('modal-add-vaccine-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const cow = appData.cows.find(c => c.id === currentEditingCowId);
        const newRecord = {
            id: crypto.randomUUID(),
            name: e.target['vaccine-name'].value,
            date: e.target['vaccine-date'].value,
        };
        cow.vaccineRecords.push(newRecord);
        saveData();
        renderModalVaccine(cow);
        renderDashboard(); // ToDoリスト更新のため
    });

    // Modal Section: Shipping
    const renderModalShipping = (cow) => {
        const form = document.getElementById('modal-shipping-form');
        const info = cow.shippingInfo;
        const today = new Date().toISOString().split('T')[0];

        form.innerHTML = `
            <h5>出荷情報</h5>
            <div class="form-group"><label>出荷日</label><input type="date" name="date" class="form-control" value="${info.date || today}"></div>
            <div class="form-group"><label>体重 (kg)</label><input type="number" name="weight" class="form-control" value="${info.weight || ''}"></div>
            <div class="form-group"><label>販売価格 (円)</label><input type="number" name="price" class="form-control" value="${info.price || ''}"></div>
            <div class="form-group"><label>販売先</label><input type="text" name="destination" class="form-control" value="${info.destination || ''}"></div>
            <div class="form-group"><label>メモ</label><textarea name="memo" class="form-control">${info.memo || ''}</textarea></div>
            
            ${!cow.isShipped ? 
            `<button type="submit" class="btn btn-warning btn-block">出荷情報を記録して「販売済み」にする</button>` :
            `<button type="submit" class="btn btn-primary btn-block">出荷情報を更新</button>
             <button type="button" id="cancel-shipping-btn" class="btn btn-secondary btn-block">出荷を取り消す</button>`
            }
        `;
        
        if (cow.isShipped) {
            document.getElementById('cancel-shipping-btn').onclick = () => {
                if (confirm('この牛の出荷を取り消し、一覧に戻しますか？\n（入力された出荷情報は保持されます）')) {
                    cow.isShipped = false;
                    saveData();
                    showToast('出荷を取り消しました');
                    closeModal();
                }
            };
        }
    };
    
    document.getElementById('modal-shipping-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const cow = appData.cows.find(c => c.id === currentEditingCowId);
        const formData = new FormData(e.target);
        
        cow.shippingInfo = {
            date: formData.get('date'),
            weight: parseFloat(formData.get('weight')) || null,
            price: parseInt(formData.get('price')) || null,
            destination: formData.get('destination'),
            memo: formData.get('memo'),
        };
        
        const wasShipped = cow.isShipped;
        cow.isShipped = true;

        saveData();
        showToast(wasShipped ? '出荷情報を更新しました' : '出荷を記録しました');
        closeModal();
    });

    // --- INITIALIZATION ---
    navigateTo('dashboard');
});
--- END OF FILE calfnote-pwa/js/script.js ---
```
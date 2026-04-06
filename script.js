let cropper; 
let scaleX = 1, scaleY = 1; 
let currentPresetFilter = ""; 
let currentDeleteId = null; 
let finalCanvasCache = null; 

// Biến "Két sắt" lưu ảnh gốc để Scale chuẩn
let baseScaleSrc = null; 
let currentScaleValue = 1;

// =========================================
// HỆ THỐNG LƯU LỊCH SỬ & CTRL+Z (UNDO) / CTRL+SHIFT+Z (REDO)
// =========================================
let historyStack = [];
let historyIndex = -1; 
let isHistoryAction = false; 
let isFirstLoad = true;

document.addEventListener('keydown', function(event) {
    if (event.target.tagName === 'INPUT' && (event.target.type === 'text' || event.target.type === 'number')) {
        return; 
    }
    const isCtrlOrCmd = event.ctrlKey || event.metaKey;
    if (isCtrlOrCmd && event.code === 'KeyZ') {
        event.preventDefault(); 
        if (event.shiftKey) { redo(); } 
        else { undo(); }
    }
});

function saveState() {
    if (isHistoryAction || !cropper) return;
    
    setTimeout(() => {
        let activeFilter = document.querySelector('.filter-card.active');
        let upscaleNode = document.querySelector('input[name="upscale"]:checked');
        
        let state = {
            src: document.getElementById('image-to-edit').src,
            baseScaleSrc: baseScaleSrc, // Ghi nhớ lại ảnh gốc trong lịch sử
            brightness: document.getElementById('brightness-slider').value,
            contrast: document.getElementById('contrast-slider').value,
            upscale: upscaleNode ? upscaleNode.value : "1",
            filter: currentPresetFilter,
            activeFilterId: activeFilter ? activeFilter.getAttribute('onclick') : "selectFilter('none', this)",
            cropData: cropper.getData()
        };
        
        if (historyIndex < historyStack.length - 1) {
            historyStack = historyStack.slice(0, historyIndex + 1);
        }

        if (historyStack.length > 0) {
            let last = historyStack[historyIndex];
            if (last && last.src === state.src && last.brightness === state.brightness && 
                last.contrast === state.contrast && last.filter === state.filter && 
                last.upscale === state.upscale &&
                JSON.stringify(last.cropData) === JSON.stringify(state.cropData)) {
                return; 
            }
        }
        
        historyStack.push(state);
        historyIndex++;

        if(historyStack.length > 20) {
            historyStack.shift(); 
            historyIndex--; 
        }
    }, 100);
}

function applyState(state) {
    // Phục hồi lại Két sắt
    baseScaleSrc = state.baseScaleSrc || null;
    currentScaleValue = state.upscale || 1;

    document.getElementById('brightness-slider').value = state.brightness;
    document.getElementById('contrast-slider').value = state.contrast;
    
    // Cập nhật lại cái chấm tròn Radio
    let upscaleRadio = document.querySelector(`input[name="upscale"][value="${currentScaleValue}"]`);
    if(upscaleRadio) upscaleRadio.checked = true;
    
    currentPresetFilter = state.filter;
    
    document.querySelectorAll('.filter-card').forEach(c => c.classList.remove('active'));
    let targetFilterCard = Array.from(document.querySelectorAll('.filter-card')).find(c => c.getAttribute('onclick') === state.activeFilterId);
    if (targetFilterCard) targetFilterCard.classList.add('active');
    
    const imgElement = document.getElementById('image-to-edit');
    
    if (imgElement.src !== state.src) {
        imgElement.src = state.src;
        cropper.replace(state.src);
        
        let onceReady = function() {
            if (state.cropData) cropper.setData(state.cropData);
            applyFilters();
            updateInputDimensions();
            imgElement.removeEventListener('ready', onceReady);
            setTimeout(() => { isHistoryAction = false; }, 100);
        };
        imgElement.addEventListener('ready', onceReady);
    } else {
        if (state.cropData) cropper.setData(state.cropData);
        applyFilters();
        updateInputDimensions();
        setTimeout(() => { isHistoryAction = false; }, 100);
    }
}

function undo() {
    if (historyIndex <= 0) return; 
    isHistoryAction = true;
    historyIndex--; 
    applyState(historyStack[historyIndex]);
}

function redo() {
    if (historyIndex >= historyStack.length - 1) return; 
    isHistoryAction = true;
    historyIndex++; 
    applyState(historyStack[historyIndex]);
}

// =========================================
// 1. QUẢN LÝ CHUYỂN TRANG
// =========================================
function goToPage(pageId) { document.querySelectorAll('.page').forEach(page => page.style.display = 'none'); document.getElementById(pageId).style.display = 'block'; }
function confirmGoHome() { document.getElementById('homeModal').style.display = 'flex'; }
function closeHomeModal() { document.getElementById('homeModal').style.display = 'none'; }
function proceedGoHome() {
    closeHomeModal(); 
    goToPage('page1'); 
    if (cropper) { cropper.destroy(); cropper = null; }
    document.getElementById('image-to-edit').src = "";
    document.getElementById('imageInput').value = ""; 
    loadRecentProjects(); 
}

// =========================================
// 2. KHỞI TẠO EDITOR 
// =========================================
function initEditor(imageSrc) {
    historyStack = [];
    historyIndex = -1;
    isFirstLoad = true;
    
    // Reset lại két sắt và Scale mỗi khi load ảnh mới
    baseScaleSrc = null;
    currentScaleValue = 1;

    goToPage('page2');
    const imageElement = document.getElementById('image-to-edit');
    imageElement.src = imageSrc; 
    document.getElementById('sample-text').style.display = 'none';

    document.querySelectorAll('.icon-tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
    document.querySelector('.icon-tab[data-tab="transform"]').classList.add('active');
    document.getElementById('transform-controls').classList.add('active');

    document.getElementById('brightness-slider').value = 100;
    document.getElementById('contrast-slider').value = 100;
    
    let upscaleDefault = document.querySelector('input[name="upscale"][value="1"]');
    if(upscaleDefault) upscaleDefault.checked = true;

    currentPresetFilter = "";
    document.querySelectorAll('.filter-card').forEach(c => c.classList.remove('active'));
    document.querySelector('.filter-card').classList.add('active'); 
    imageElement.style.filter = "none";

    if (cropper) cropper.destroy();

    cropper = new Cropper(imageElement, {
        viewMode: 1, dragMode: 'crop', aspectRatio: NaN, autoCropArea: 1, background: false, responsive: false, restore: false, movable: false, zoomable: false, zoomOnWheel: false, zoomOnTouch: false, toggleDragModeOnDblclick: false,
        ready() { updateInputDimensions(); if (isFirstLoad) { saveState(); isFirstLoad = false; } },
        cropend() { updateInputDimensions(); saveState(); }
    });
}

function triggerFileInput() { document.getElementById('imageInput').click(); }
function handleFileUpload(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function(e) { initEditor(e.target.result); };
    reader.readAsDataURL(file); 
}
function editExistingProject(imageSrc) { initEditor(imageSrc); }

// =========================================
// 3. LOGIC CẮT, XOAY, LẬT & UPSCALE TỪ GỐC
// =========================================
function updateInputDimensions() {
    if (cropper) {
        const data = cropper.getData();
        document.getElementById('input-height').value = Math.round(data.height);
        document.getElementById('input-width').value = Math.round(data.width);
    }
}

function setCropDimension() {
    if (!cropper) return;
    let w = parseFloat(document.getElementById('input-width').value);
    let h = parseFloat(document.getElementById('input-height').value);
    cropper.setData({ width: w, height: h });
    saveState();
}

function applyCrop() {
    if (!cropper) return;
    const croppedCanvas = cropper.getCroppedCanvas();
    const newSrc = croppedCanvas.toDataURL("image/png", 1.0);
    document.getElementById('image-to-edit').src = newSrc;
    cropper.replace(newSrc);
    
    // Khi Cắt, kích thước ảnh vật lý thay đổi => Reset lại két sắt về 1x
    baseScaleSrc = null;
    currentScaleValue = 1;
    let r = document.querySelector('input[name="upscale"][value="1"]');
    if(r) r.checked = true;

    setTimeout(saveState, 150); 
}

function transformImage(action, value) {
    if (!cropper) return;
    const sourceCanvas = cropper.getCroppedCanvas();
    if (!sourceCanvas) return;

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    if (action === 'rotate') {
        if (Math.abs(value) === 90) { canvas.width = sourceCanvas.height; canvas.height = sourceCanvas.width; } 
        else { canvas.width = sourceCanvas.width; canvas.height = sourceCanvas.height; }
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate((value * Math.PI) / 180);
        ctx.drawImage(sourceCanvas, -sourceCanvas.width / 2, -sourceCanvas.height / 2);
    } 
    else if (action === 'flipH') {
        canvas.width = sourceCanvas.width; canvas.height = sourceCanvas.height;
        ctx.translate(canvas.width, 0); ctx.scale(-1, 1); ctx.drawImage(sourceCanvas, 0, 0);
    } 
    else if (action === 'flipV') {
        canvas.width = sourceCanvas.width; canvas.height = sourceCanvas.height;
        ctx.translate(0, canvas.height); ctx.scale(1, -1); ctx.drawImage(sourceCanvas, 0, 0);
    }

    const newSrc = canvas.toDataURL("image/png", 1.0);
    document.getElementById('image-to-edit').src = newSrc;
    cropper.replace(newSrc);

    // Xoay/Lật cũng thay đổi vật lý => Reset lại két sắt
    baseScaleSrc = null;
    currentScaleValue = 1;
    let r = document.querySelector('input[name="upscale"][value="1"]');
    if(r) r.checked = true;

    setTimeout(saveState, 150); 
}

// HÀM PHÓNG TO (LUÔN TÍNH THEO ẢNH GỐC)
function upscaleImage(scale) {
    if (!cropper) return;
    if (scale == currentScaleValue) return; 

    if (!baseScaleSrc) {
        baseScaleSrc = document.getElementById('image-to-edit').src;
    }

    const img = new Image();
    img.onload = function() {
        if (img.width * scale > 16000 || img.height * scale > 16000) {
            alert("Bức ảnh này to quá mức giới hạn của trình duyệt rồi! Bạn hãy chọn mức nhỏ hơn nhé.");
            document.querySelector(`input[name="upscale"][value="${currentScaleValue}"]`).checked = true;
            return;
        }

        const canvas = document.createElement('canvas');
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext('2d');

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        const newSrc = canvas.toDataURL("image/png", 1.0);
        document.getElementById('image-to-edit').src = newSrc;
        cropper.replace(newSrc);
        
        currentScaleValue = scale; 
        
        setTimeout(() => {
            updateInputDimensions();
            saveState();
        }, 200);
    };
    
    img.src = baseScaleSrc; 
}

// =========================================
// 4. LOGIC ĐỘ SÁNG, TƯƠNG PHẢN & FILTER
// =========================================
function selectFilter(filterName, element) {
    if (element.classList.contains('active') && filterName !== 'none') {
        document.querySelectorAll('.filter-card').forEach(c => c.classList.remove('active'));
        let normalCard = document.querySelector('.filter-card[onclick*="none"]');
        if(normalCard) normalCard.classList.add('active');
        
        currentPresetFilter = '';
        applyFilters();
        saveState();
        return;
    }

    document.querySelectorAll('.filter-card').forEach(c => c.classList.remove('active'));
    element.classList.add('active');

    switch(filterName) {
        case 'vivid': currentPresetFilter = 'saturate(150%) contrast(110%)'; break;
        case 'vintage': currentPresetFilter = 'sepia(40%) contrast(85%) brightness(110%)'; break;
        case 'warm': currentPresetFilter = 'sepia(30%) saturate(140%)'; break;
        case 'cool': currentPresetFilter = 'sepia(30%) hue-rotate(180deg) saturate(120%)'; break;
        case 'sepia': currentPresetFilter = 'sepia(100%)'; break;
        case 'grayscale': currentPresetFilter = 'grayscale(100%)'; break;
        default: currentPresetFilter = ''; 
    }
    applyFilters(); 
    saveState();
}

function applyFilters() {
    if (!cropper) return;
    let brightVal = document.getElementById('brightness-slider').value;
    let contrastVal = document.getElementById('contrast-slider').value;

    let filterString = `brightness(${brightVal}%) contrast(${contrastVal}%) ${currentPresetFilter}`.trim();
    
    document.querySelectorAll('.cropper-container img, .cropper-view-box img').forEach(img => {
        img.style.filter = filterString;
    });
}

// =========================================
// 5. BẢNG EXPORT & TÍNH DUNG LƯỢNG
// =========================================
function getProcessedCanvas() {
    const croppedCanvas = cropper.getCroppedCanvas();
    const finalCanvas = document.createElement('canvas');
    finalCanvas.width = croppedCanvas.width;
    finalCanvas.height = croppedCanvas.height;
    const ctx = finalCanvas.getContext('2d');
    
    let brightVal = document.getElementById('brightness-slider').value;
    let contrastVal = document.getElementById('contrast-slider').value;
    let colorFilter = `brightness(${brightVal}%) contrast(${contrastVal}%) ${currentPresetFilter}`.trim();

    ctx.filter = colorFilter;
    ctx.drawImage(croppedCanvas, 0, 0);

    return finalCanvas;
}

function openExportModal() { 
    if (!cropper) return; 
    document.getElementById('exportModal').style.display = 'flex'; 
    finalCanvasCache = getProcessedCanvas(); 
    updateExportPreview(); 
}

function closeExportModal() { 
    document.getElementById('exportModal').style.display = 'none'; 
    finalCanvasCache = null; 
}

function updateExportPreview() {
    if (!finalCanvasCache) return;
    const format = document.getElementById('exportFormat').value;
    
    const dataUrl = finalCanvasCache.toDataURL(format, 0.9);
    document.getElementById('export-preview-img').src = dataUrl;

    let bytes = Math.round((dataUrl.length - 22) * 3 / 4);
    let sizeText = "";
    if (bytes < 1024 * 1024) { sizeText = (bytes / 1024).toFixed(1) + " KB"; } 
    else { sizeText = (bytes / (1024 * 1024)).toFixed(2) + " MB"; }
    document.getElementById('export-file-size').innerText = "Dung lượng: ~" + sizeText;
}

async function proceedExportDownload() {
    if (!finalCanvasCache) return;
    let rawName = document.getElementById('exportFileName').value || "haidev_edit";
    let format = document.getElementById('exportFormat').value; 
    let ext = format === 'image/jpeg' ? '.jpg' : format === 'image/png' ? '.png' : '.webp';
    let fullName = rawName + ext;
    const dataUrl = finalCanvasCache.toDataURL(format, 0.9);

    const link = document.createElement('a');
    link.download = fullName;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    closeExportModal();

    try {
        const response = await fetch('/api/save_project', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ name: fullName, image: dataUrl })
        });
        const result = await response.json();
        if (result.status === "success") { proceedGoHome(); }
    } catch (error) { console.error("Lỗi lưu DB:", error); }
}

// =========================================
// 6. LOGIC TRANG 1 & MODAL XÓA 
// =========================================
async function loadRecentProjects() {
    try {
        const response = await fetch('/api/get_projects');
        const projects = await response.json();
        const list = document.getElementById('projectList');
        if (projects.length === 0) { list.innerHTML = `<p style="text-align:center;color:#666;">Chưa có project nào.</p>`; return; }
        
        list.innerHTML = projects.map(proj => `
            <div class="project-item" id="project-${proj.id}" onclick="editExistingProject('${proj.image}')">
                <img src="${proj.image}">
                <div class="project-info"><p>${proj.name}</p><span class="project-time"><i class="far fa-clock"></i> ${proj.time || 'Không rõ'}</span></div>
                <button class="delete-btn" onclick="openDeleteModal(${proj.id}, event)" title="Xóa dự án"><i class="fas fa-trash-alt"></i></button>
            </div>
        `).join('');
    } catch (error) { console.error("Lỗi tải project:", error); }
}

function openDeleteModal(id, event) { event.stopPropagation(); currentDeleteId = id; document.getElementById('deleteModal').style.display = 'flex'; }
function closeDeleteModal() { currentDeleteId = null; document.getElementById('deleteModal').style.display = 'none'; }
async function confirmDeleteProject() {
    if (!currentDeleteId) return;
    let id = currentDeleteId;
    closeDeleteModal(); 
    try {
        const response = await fetch(`/api/delete_project/${id}`, { method: 'DELETE' });
        const result = await response.json();
        if (result.status === "success") {
            const item = document.getElementById(`project-${id}`);
            if (item) { item.style.transform = "translateX(100px)"; item.style.opacity = "0"; setTimeout(() => { loadRecentProjects(); }, 300); }
        }
    } catch (error) { console.error("Lỗi xóa:", error); }
}

function searchProject() {
    let term = document.getElementById('searchBar').value.toLowerCase();
    let items = document.querySelectorAll('.project-item');
    items.forEach(item => {
        let name = item.querySelector('.project-info p').innerText.toLowerCase();
        item.style.display = name.includes(term) ? 'flex' : 'none';
    });
}
window.onload = function() { loadRecentProjects(); };

// =========================================
// 7. CHUYỂN TAB SIDEBAR 
// =========================================
document.querySelectorAll('.icon-tab').forEach(tab => {
    tab.addEventListener('click', () => {
        document.querySelectorAll('.icon-tab').forEach(t => t.classList.remove('active'));
        document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
        tab.classList.add('active');
        const tabName = tab.getAttribute('data-tab');
        document.getElementById(tabName + '-controls').classList.add('active');
    });
});
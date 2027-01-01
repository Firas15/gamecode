<?php

const GC_ADVENT_ENABLED = false;

function gc_advent_return_url($source): ?string {
    return GC_ADVENT_ENABLED && $source === 'advent' && !empty($_SESSION['advent_return']) ? '/pages/advent.php' : null;
}

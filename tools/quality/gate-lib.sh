#!/usr/bin/env bash
# Shared run-all-then-summarize helpers for Host gates (REFERENCE.md Host gate contract).
# Sourced by tools/quality/<pack>/gate.sh as ../gate-lib.sh. Not a Host entrypoint.
# Host gates set the global `mode` (or call quality_gate_parse_args) before calling
# quality_gate_require_mode / finish.
# shellcheck shell=bash

_quality_gate_tmp=""
_quality_gate_par_dir=""
_qg_par_names=()
_qg_par_pids=()
_qg_par_cmds=()
_qg_par_running=0
_qg_par_reaped=0

quality_gate_cleanup() {
	if [[ -n "${_quality_gate_tmp:-}" ]]; then
		rm -f "${_quality_gate_tmp}"
		_quality_gate_tmp=""
	fi
	if [[ -n "${_quality_gate_par_dir:-}" ]]; then
		rm -rf "${_quality_gate_par_dir}"
		_quality_gate_par_dir=""
	fi
}

_quality_gate_is_verbose() {
	case "${QUALITY_GATE_VERBOSE:-}" in
		"" | 0 | [Ff][Aa][Ll][Ss][Ee]) return 1 ;;
		*) return 0 ;;
	esac
}

# Parse common gate flags (--verbose, --base <ref>) and positional args from "$@".
# Sets global `mode` (default: full) and `quality_gate_args` (remaining positional args).
# Exports QUALITY_GATE_VERBOSE=1 when --verbose is passed and QUALITY_GATE_BASE=<ref>
# when --base is passed so dispatched Host gates and helpers inherit them.
quality_gate_parse_args() {
	local positional=()
	while (($# > 0)); do
		case "$1" in
			--verbose)
				QUALITY_GATE_VERBOSE=1
				export QUALITY_GATE_VERBOSE
				shift
				;;
			--base)
				if [[ -z "${2:-}" ]]; then
					echo "error: --base requires a git ref" >&2
					exit 2
				fi
				QUALITY_GATE_BASE="$2"
				export QUALITY_GATE_BASE
				shift 2
				;;
			--base=*)
				QUALITY_GATE_BASE="${1#--base=}"
				[[ -n "${QUALITY_GATE_BASE}" ]] || { echo "error: --base requires a git ref" >&2; exit 2; }
				export QUALITY_GATE_BASE
				shift
				;;
			--)
				shift
				;;
			*)
				positional+=("$1")
				shift
				;;
		esac
	done

	if ((${#positional[@]} > 0)); then
		mode="${positional[0]}"
		if ((${#positional[@]} > 1)); then
			# shellcheck disable=SC2034 # read by Host gates with extra positional args (e.g. js-ts)
			quality_gate_args=("${positional[@]:1}")
		else
			# shellcheck disable=SC2034
			quality_gate_args=()
		fi
	else
		mode="full"
		# shellcheck disable=SC2034
		quality_gate_args=()
	fi
}

# List existing modified, added, or untracked non-ignored files relative to the repo root.
# Text by default for interactive use. Gate callers use -z for lossless paths.
quality_changed_files() (
	set -o pipefail
	local base="${QUALITY_GATE_BASE:-}" nul=0
	while (($#)); do
		case "$1" in
			-z) nul=1 ;;
			--base) base="${2:-}"; [[ -n "${base}" ]] || return 2; shift ;;
			--base=*) base="${1#--base=}"; [[ -n "${base}" ]] || return 2 ;;
			*) return 2 ;;
		esac
		shift
	done
	local commit
	if ! commit="$(git rev-parse --verify --quiet --end-of-options "${base:-HEAD}^{commit}")"; then
		if [[ -n "${base}" ]] || ! git symbolic-ref -q HEAD >/dev/null; then
			echo "error: invalid diff base: ${base:-HEAD}" >&2
			return 2
		fi
		# No initial commit yet. Compare the worktree with the empty tree.
		commit="$(git hash-object -t tree /dev/null)" || return 2
	fi
	{
		git diff -z --name-only --diff-filter=ACMR "${commit}" -- || exit 2
		git ls-files -z --others --exclude-standard || exit 2
	} | LC_ALL=C sort -zu | while IFS= read -r -d '' f; do
		if [[ -f "${f}" ]]; then
			if ((nul)); then printf '%s\0' "${f}"; else printf '%s\n' "${f}"; fi
		fi
	done
)

# Process substitution hides producer failures. Read only after Git succeeds.
quality_load_changed_files() {
	local paths rc=0
	paths="$(mktemp)" || return 2
	quality_changed_files -z >"${paths}" || rc=2
	if ((rc == 0)); then
		# shellcheck disable=SC2034 # consumed by the calling Host gate
		mapfile -d '' -t changed_files <"${paths}" || rc=2
	fi
	rm -f "${paths}"
	return "${rc}"
}

# Hash of the working tree's exact content (tracked + untracked, not ignored).
# Uses a scratch index and object store, so the repo's own are untouched.
# Fails outside git and with submodules, whose inner changes it cannot see.
quality_tree_id() (
	top="$(git rev-parse --show-toplevel 2>/dev/null)" || exit 1
	cd "${top}" || exit 1
	[[ ! -f .gitmodules ]] || exit 1
	index="$(git rev-parse --path-format=absolute --git-path index)" || exit 1
	objects="$(git rev-parse --path-format=absolute --git-path objects)" || exit 1
	scratch="$(mktemp -d)" || exit 1
	trap 'rm -rf "${scratch}"' EXIT
	mkdir "${scratch}/objects"
	if [[ -f "${index}" ]]; then cp -p "${index}" "${scratch}/index"; fi
	export GIT_INDEX_FILE="${scratch}/index"
	export GIT_OBJECT_DIRECTORY="${scratch}/objects"
	export GIT_ALTERNATE_OBJECT_DIRECTORIES="${objects}"
	git add -A >/dev/null 2>&1 && git write-tree 2>/dev/null
)

# Record of the last tree this gate passed on, inside the git dir (never committed).
_quality_gate_pass_file() {
	local key
	key="$(printf '%s' "$0 $1 ${quality_gate_args[*]-}" | git hash-object --stdin)" || return 1
	git rev-parse --path-format=absolute --git-path "quality-kit/pass-${key}"
}

# Hooks set QUALITY_GATE_SKIP_UNCHANGED=1 so a tree that already passed is not
# gated twice. Explicit runs always do the work. Host gates call this once `mode` is set.
quality_gate_skip_unchanged() {
	_qg_tree=""
	[[ "${mode}" != "diff" ]] || return 0
	_qg_tree="$(quality_tree_id)" || { _qg_tree=""; return 0; }
	[[ "${QUALITY_GATE_SKIP_UNCHANGED:-}" == "1" ]] || return 0
	local file
	file="$(_quality_gate_pass_file "${mode}")" || return 0
	if [[ -f "${file}" && "$(<"${file}")" == "${_qg_tree}" ]]; then
		echo "# gate:${mode} ok (unchanged since last pass)"
		exit 0
	fi
}

_quality_gate_record_pass() {
	[[ -n "${_qg_tree:-}" ]] || return 0
	local tier file
	for tier in fast full; do
		file="$(_quality_gate_pass_file "${tier}")" || return 0
		mkdir -p "${file%/*}" && printf '%s\n' "${_qg_tree}" >"${file}" || return 0
		[[ "${mode}" != "${tier}" ]] || break
	done
}

_quality_gate_start_timer() {
	if [[ -n "${EPOCHREALTIME:-}" ]]; then
		local rt="${EPOCHREALTIME}"
		local sec="${rt%%[.,]*}"
		local frac="${rt#*[.,]}"
		frac="${frac:-0}"
		_qg_t0_ds=$((sec * 10 + 10#${frac:0:1}))
		_qg_t0_s=""
	else
		_qg_t0_ds=""
		_qg_t0_s="${SECONDS}"
	fi
}

_quality_gate_format_elapsed() {
	if [[ -n "${_qg_t0_ds:-}" && -n "${EPOCHREALTIME:-}" ]]; then
		local rt="${EPOCHREALTIME}"
		local sec="${rt%%[.,]*}"
		local frac="${rt#*[.,]}"
		frac="${frac:-0}"
		local now_ds=$((sec * 10 + 10#${frac:0:1}))
		local diff=$((now_ds - _qg_t0_ds))
		if ((diff < 0)); then diff=0; fi
		_qg_elapsed="$((diff / 10)).$((diff % 10))s"
	else
		local t0="${_qg_t0_s:-0}"
		local diff=$((SECONDS - t0))
		if ((diff < 0)); then diff=0; fi
		_qg_elapsed="${diff}s"
	fi
}

# Clear the failure list (Hosts that parse mode themselves call this instead of require_mode).
quality_gate_begin() {
	failed=()
	_qg_par_names=()
	_qg_par_pids=()
	_qg_par_cmds=()
	_qg_par_running=0
	_qg_par_reaped=0
	trap quality_gate_cleanup EXIT
}

# Validate `mode` (already set by the caller) and clear the failure list.
# Usage string is appended after `$0` on bad input (default: [diff|fast|full]).
quality_gate_require_mode() {
	local usage="${1:-[diff|fast|full]}"
	# shellcheck disable=SC2154 # mode set by Host gate before sourcing this lib
	case "${mode}" in
		diff|fast|full) ;;
		*)
			echo "usage: $0 ${usage}" >&2
			exit 2
			;;
	esac
	quality_gate_begin
}

_quality_gate_print_capped() {
	local file="$1"
	shift
	local max_lines="${QUALITY_GATE_MAX_LINES:-80}"
	local total_lines
	total_lines="$(wc -l < "${file}")"
	total_lines="${total_lines// /}"

	if ((total_lines <= max_lines)); then
		cat "${file}"
		return 0
	fi

	local head_lines=$(( (max_lines * 5 + 4) / 8 ))
	if ((head_lines < 1 && max_lines >= 1)); then
		head_lines=1
	fi
	local tail_lines=$((max_lines - head_lines))
	local omitted=$((total_lines - head_lines - tail_lines))

	if ((head_lines > 0)); then
		head -n "${head_lines}" "${file}"
	fi
	echo "[... ${omitted} lines omitted; re-run with --verbose or QUALITY_GATE_VERBOSE=1, or run: $*]"
	if ((tail_lines > 0)); then
		tail -n "${tail_lines}" "${file}"
	fi
}

# Run one named step; failures append to `failed` and do not abort the gate.
step() {
	local name="$1"
	shift

	if _quality_gate_is_verbose; then
		echo "==> ${name}"
		if ! "$@"; then
			failed+=("${name}")
		fi
		return 0
	fi

	local tmp rc=0
	tmp="$(mktemp)"
	_quality_gate_tmp="${tmp}"

	_quality_gate_start_timer
	if "$@" >"${tmp}" 2>&1; then
		rc=0
	else
		rc=$?
	fi
	_quality_gate_format_elapsed

	if ((rc == 0)); then
		echo "✓ ${name} (${_qg_elapsed})"
	else
		failed+=("${name}")
		echo "✗ ${name} (${_qg_elapsed})"
		_quality_gate_print_capped "${tmp}" "$@"
	fi

	rm -f "${tmp}"
	_quality_gate_tmp=""
}

_quality_gate_wait_slot() {
	local max_jobs="$1"
	while ((_qg_par_running >= max_jobs)); do
		if ((BASH_VERSINFO[0] > 4 || (BASH_VERSINFO[0] == 4 && BASH_VERSINFO[1] >= 3))); then
			wait -n 2>/dev/null || true
		else
			wait "${_qg_par_pids[_qg_par_reaped]}" 2>/dev/null || true
			_qg_par_reaped=$((_qg_par_reaped + 1))
		fi
		_qg_par_running=$((_qg_par_running - 1))
	done
}

# Queue an independent read-only step for concurrent execution (capped by
# QUALITY_GATE_JOBS, default 4). Falls back to serial `step` when verbose or
# QUALITY_GATE_JOBS=1. Call `flush_parallel` to emit results in registration order.
step_parallel() {
	local name="$1"
	shift

	local jobs="${QUALITY_GATE_JOBS:-4}"
	if _quality_gate_is_verbose || ! [[ "${jobs}" =~ ^[0-9]+$ ]] || ((jobs <= 1)); then
		step "${name}" "$@"
		return 0
	fi

	if [[ -z "${_quality_gate_par_dir:-}" ]]; then
		_quality_gate_par_dir="$(mktemp -d)"
	fi

	_quality_gate_wait_slot "${jobs}"

	local idx="${#_qg_par_names[@]}"
	local out_file="${_quality_gate_par_dir}/${idx}.out"
	local rc_file="${_quality_gate_par_dir}/${idx}.rc"
	local time_file="${_quality_gate_par_dir}/${idx}.time"

	(
		_quality_gate_start_timer
		local rc=0
		if "$@" >"${out_file}" 2>&1; then
			rc=0
		else
			rc=$?
		fi
		_quality_gate_format_elapsed
		printf '%s\n' "${rc}" >"${rc_file}"
		printf '%s\n' "${_qg_elapsed}" >"${time_file}"
	) &

	_qg_par_names+=("${name}")
	_qg_par_pids+=("$!")
	_qg_par_cmds+=("$*")
	_qg_par_running=$((_qg_par_running + 1))
}

# Wait for all queued `step_parallel` jobs and emit results strictly in
# registration order so gate output and failure summaries stay deterministic.
flush_parallel() {
	local count="${#_qg_par_names[@]}"
	if ((count == 0)); then
		return 0
	fi

	local i name pid out_file rc_file time_file rc elapsed
	for ((i = 0; i < count; i++)); do
		name="${_qg_par_names[i]}"
		pid="${_qg_par_pids[i]}"
		wait "${pid}" 2>/dev/null || true

		out_file="${_quality_gate_par_dir}/${i}.out"
		rc_file="${_quality_gate_par_dir}/${i}.rc"
		time_file="${_quality_gate_par_dir}/${i}.time"

		rc=1
		if [[ -f "${rc_file}" ]]; then
			rc="$(<"${rc_file}")"
		fi
		elapsed="0s"
		if [[ -f "${time_file}" ]]; then
			elapsed="$(<"${time_file}")"
		fi

		if ((rc == 0)); then
			echo "✓ ${name} (${elapsed})"
		else
			failed+=("${name}")
			echo "✗ ${name} (${elapsed})"
			if [[ -f "${out_file}" ]]; then
				_quality_gate_print_capped "${out_file}" "${_qg_par_cmds[i]}"
			fi
		fi
	done

	if [[ -n "${_quality_gate_par_dir:-}" ]]; then
		rm -rf "${_quality_gate_par_dir}"
		_quality_gate_par_dir=""
	fi
	_qg_par_names=()
	_qg_par_pids=()
	_qg_par_cmds=()
	_qg_par_running=0
	_qg_par_reaped=0
}

quality_gate_succeeded() {
	flush_parallel
	((${#failed[@]} == 0))
}

# Print the success/failure summary and exit (0 or 1).
quality_gate_finish() {
	if quality_gate_succeeded; then
		_quality_gate_record_pass
		echo "# gate:${mode} ok"
		exit 0
	fi
	echo
	echo "# gate:${mode} FAILED: ${failed[*]}"
	exit 1
}

# Failure summary without exiting — for Hosts that print extra diagnostics first.
quality_gate_print_failure() {
	echo
	echo "# gate:${mode} FAILED: ${failed[*]}"
}

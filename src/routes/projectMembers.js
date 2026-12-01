const express = require('express');
const router = express.Router();
const pool = require('../db');


router.post('/api/projects/:id/members', async (req, res) => {
    try {
        const { id } = req.params;
        const { user_id, role } = req.body;
        const papelNovo = role || 'member';
        const projetoId = Number(id);
        const usuarioId = Number(user_id);

        if (
            !Number.isInteger(projetoId) ||
            projetoId <= 0 ||
            !Number.isInteger(usuarioId) ||
            usuarioId <= 0
        ) {
            return res.status(400).json({
                erro: 'Informe IDs válidos para o projeto e o usuário.'
            });
        }

        if (!['member', 'vice_leader'].includes(papelNovo)) {
            return res.status(400).json({
                erro: 'Papel inválido para inclusão de membro.'
            });
        }

        const permissao = await pool.query(
            `SELECT role
            FROM project_members
            WHERE project_id = $1
            AND user_id = $2`,
            [projetoId, req.session.userId]
        );

        if (permissao.rows.length === 0) {
            return res.status(403).json({
                erro: 'Você não participa deste projeto.'
            });
        }

        const papelSolicitante = permissao.rows[0].role;

        if (papelSolicitante !== 'leader' &&
            papelSolicitante !== 'vice_leader') {
            return res.status(403).json({
                erro: 'Você não tem permissão para gerenciar membros.'
            });
        }

        if (papelNovo === 'vice_leader' && papelSolicitante !== 'leader') {
            return res.status(403).json({
                erro: 'Somente o líder pode nomear vice-líderes.'
            });
        }

        const resultado = await pool.query(
            `INSERT INTO project_members (project_id, user_id, role)
            VALUES ($1, $2, $3)
            RETURNING *`,
            [projetoId, usuarioId, papelNovo]
        );

        res.status(201).json(resultado.rows[0]);

    } catch (erro) {
        console.error(erro);

        if (erro.code === '23505') {
            return res.status(409).json({
                erro: 'Este usuário já participa do projeto.'
            });
        }

        if (erro.code === '23503') {
            return res.status(404).json({
                erro: 'Projeto ou usuário não encontrado.'
            });
        }

        res.status(500).json({
            erro: 'Erro ao adicionar membro ao projeto.'
        });
    }
});

router.get('/api/projects/:id/members', async (req, res) => {
    try {
        const { id } = req.params;
        const projetoId = Number(id);

        if (!Number.isInteger(projetoId) || projetoId <= 0) {
            return res.status(400).json({
                erro: 'ID do projeto inválido.'
            });
        }

        const permissao = await pool.query(
            `SELECT 1
            FROM project_members
            WHERE project_id = $1
            AND user_id = $2`,
            [projetoId, req.session.userId]
        );

        if (permissao.rows.length === 0) {
            return res.status(403).json({
                erro: 'Você não participa deste projeto.'
            });
        }
        const resultado = await pool.query(
            `SELECT
                users.id,
                users.name,
                users.email,
                project_members.role,
                project_members.joined_at
             FROM project_members
             INNER JOIN users
                ON project_members.user_id = users.id
             WHERE project_members.project_id = $1
             ORDER BY users.name`,
            [projetoId]
        );

        res.json(resultado.rows);

    } catch (erro) {
        console.error(erro);
        res.status(500).json({
            erro: 'Erro ao buscar membros do projeto.'
        });
    }
});

router.delete('/api/projects/:id/members/:userId', async (req, res) => {
    try {
        const { id, userId } = req.params;
        const projetoId = Number(id);
        const usuarioId = Number(userId);

        if (
            !Number.isInteger(projetoId) ||
            projetoId <= 0 ||
            !Number.isInteger(usuarioId) ||
            usuarioId <= 0
        ) {
            return res.status(400).json({
                erro: 'IDs do projeto e do usuário inválidos.'
            });
        }

        const permissao = await pool.query(
            `SELECT user_id, role
            FROM project_members
            WHERE project_id = $1
            AND user_id IN ($2, $3)`,
            [projetoId, req.session.userId, usuarioId]
        );

        const solicitante = permissao.rows.find(
            membro => membro.user_id === req.session.userId
        );

        const membroRemovido = permissao.rows.find(
            membro => membro.user_id === usuarioId
        );

        if (!solicitante) {
            return res.status(403).json({
                erro: 'Você não participa deste projeto.'
            });
        }
        if (
            solicitante.role !== 'leader' &&
            solicitante.role !== 'vice_leader'
        ) {
            return res.status(403).json({
                erro: 'Você não tem permissão para remover membros.'
            });
        }
        if (!membroRemovido) {
            return res.status(404).json({
                erro: 'Membro não encontrado neste projeto.'
            });
        }
        if (membroRemovido.role === 'leader') {
            return res.status(403).json({
                erro: 'O líder do projeto não pode ser removido.'
            });
        }
        if (
            solicitante.role === 'vice_leader' &&
            membroRemovido.role === 'vice_leader'
        ) {
            return res.status(403).json({
                erro: 'Vice-líderes não podem remover outros vice-líderes.'
            });
        }

        const resultado = await pool.query(
            `DELETE FROM project_members
             WHERE project_id = $1 AND user_id = $2
             RETURNING *`,
            [projetoId, usuarioId]
        );

        if (resultado.rows.length === 0) {
            return res.status(404).json({
                erro: 'Membro não encontrado neste projeto.'
            });
        }

        res.json({
            mensagem: 'Membro removido do projeto com sucesso.',
            membro: resultado.rows[0]
        });

    } catch (erro) {
        console.error(erro);

        res.status(500).json({
            erro: 'Erro ao remover membro do projeto.'
        });
    }
});

module.exports = router;